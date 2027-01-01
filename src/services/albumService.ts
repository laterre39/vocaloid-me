import prisma from '@/lib/prisma';
import { isMissingColumnError } from '@/lib/prismaError';
import {
  assertNonEmpty,
  EmptyCacheResultError,
  isEmptyCacheResultError,
} from '@/lib/emptyCacheResult';
import { isTransientStatus, withRetry } from '@/lib/fetchWithRetry';
import { unstable_cache } from 'next/cache';
import {
  albumProducers,
  resolveAlbumArtist,
  type AlbumArtistEntry,
} from '@/lib/albumArtist';
import { albumAnchorId } from '@/lib/albumAnchor';
import {
  albumGenres,
  albumVocalists,
  discTypeLabel,
  parseNameList,
  type AlbumTagEntry,
} from '@/lib/albumMeta';
import {
  selectAlbumLinkCandidates,
  sortAlbumLinks,
  type AlbumLinkCandidate,
} from '@/lib/albumLinks';

export type { AlbumLinkCandidate };

/**
 * 앨범 큐레이션 (하이브리드).
 *
 * DB(voca_album)에는 큐레이션 정보(VocaDB 앨범 ID, 한국어 추천 코멘트,
 * 추천 노출 여부, 순서)만 저장하고, 커버·트랙·링크 같은 메타데이터는
 * VocaDB 앨범 API에서 조회한다. 랭킹과 같은 6시간 캐시를 쓴다.
 *
 * 마이그레이션이 아직 적용되지 않은 환경에서는 테이블이 없어 조회가
 * 실패할 수 있다. 그 경우 빈 목록을 반환해 위젯/페이지가 깨지지 않게 한다.
 * Prisma 클라이언트 생성 전에도 타입 검사가 깨지지 않도록 delegate를
 * 최소 인터페이스로 캐스팅해 접근한다 (rankingSnapshotService와 동일 패턴).
 */

export interface VocaAlbumRow {
  id: number;
  vocadb_id: number | null;
  comment: string | null;
  is_featured: boolean;
  order: number;
  // 어드민 수정본 (마이그레이션 전 행 조회에서는 없을 수 있다)
  title?: string | null;
  artist?: string | null;
  release_year?: number | null;
  release_date?: Date | string | null;
  cover_url?: string | null;
  tracks?: unknown;
  purchase_links?: unknown;
  disc_type?: string | null;
  genres?: string | null;
  vocalists?: string | null;
  producers?: string | null;
}

/** 어드민 수정본 저장 데이터. undefined인 필드는 건드리지 않는다. */
export interface AlbumEditData {
  title?: string | null;
  artist?: string | null;
  release_year?: number | null;
  release_date?: Date | null;
  cover_url?: string | null;
  tracks?: AlbumTrack[] | null;
  purchase_links?: AlbumLink[] | null;
  disc_type?: string | null;
  genres?: string | null;
  vocalists?: string | null;
  producers?: string | null;
}

export interface AlbumDelegate {
  findMany: (args: {
    orderBy: { id: 'desc' };
    select?: Record<string, boolean>;
  }) => Promise<VocaAlbumRow[]>;
  findFirst: (args: {
    orderBy: { order: 'desc' };
  }) => Promise<VocaAlbumRow | null>;
  findUnique: (args: {
    where: { id: number };
  }) => Promise<VocaAlbumRow | null>;
  create: (args: {
    data: {
      vocadb_id: number | null;
      comment: string | null;
      is_featured: boolean;
      order: number;
    } & AlbumEditData;
  }) => Promise<VocaAlbumRow>;
  update: (args: {
    where: { id: number };
    data: {
      vocadb_id?: number | null;
      comment?: string | null;
      is_featured?: boolean;
      order?: number;
    } & AlbumEditData;
  }) => Promise<VocaAlbumRow>;
  delete: (args: { where: { id: number } }) => Promise<VocaAlbumRow>;
}

/** 수정본 컬럼이 아직 없는 DB인지 판정한다 (Prisma P2022). */
export const isMissingAlbumColumnError = isMissingColumnError;

/** vocadb_id NOT NULL 제약이 아직 남은 DB인지 판정한다 (직접 등록 전 SQL 필요). */
export function isVocadbIdNotNullError(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  if (code === 'P2011') return true;
  const message = error instanceof Error ? error.message : '';
  return /vocadb_id.*not.?null|null constraint.*vocadb_id/i.test(message);
}

const LEGACY_ALBUM_SELECT = {
  id: true,
  vocadb_id: true,
  comment: true,
  is_featured: true,
  order: true,
};

/**
 * 앨범 행 전체 조회. 수정본 컬럼 마이그레이션 전이면 기존 컬럼만
 * 조회해 페이지·어드민이 깨지지 않게 한다.
 */
export async function findAlbumRows(
  delegate: AlbumDelegate,
): Promise<VocaAlbumRow[]> {
  try {
    // 전체 목록은 등록 최신순. 추천 순서는 order 필드로 따로 정렬한다.
    return await delegate.findMany({
      orderBy: { id: 'desc' },
    });
  } catch (error) {
    if (!isMissingAlbumColumnError(error)) throw error;
    return delegate.findMany({
      orderBy: { id: 'desc' },
      select: LEGACY_ALBUM_SELECT,
    });
  }
}

export function getAlbumDelegate(): AlbumDelegate | null {
  const delegate = (
    prisma as unknown as { vocaAlbum?: AlbumDelegate }
  ).vocaAlbum;
  return delegate ?? null;
}

export interface AlbumTrack {
  name: string;
  artistString: string;
  lengthSeconds: number | null;
}

export interface AlbumLink {
  description: string;
  url: string;
}

export interface CuratedAlbum {
  id: number;
  vocadbId: number | null;
  /** 앨범 페이지 앵커 ID (직접 등록은 내부 id 기반). */
  anchorId: string;
  name: string;
  artistString: string;
  coverUrl: string | null;
  releaseYear: number | null;
  releaseDate: string | null;
  /** 종류 라벨 (예: 컴필레이션). 저장값이 없으면 VocaDB discType 변환. */
  discType: string;
  genres: string[];
  vocalists: string[];
  ratingAverage: number | null;
  comment: string | null;
  isFeatured: boolean;
  order: number;
  tracks: AlbumTrack[];
  /** 서포트 제외 참여 프로듀서 (목록 행 표기용). */
  producers: string[];
  /** 폼에서 체크·직접 추가해 저장한 링크만. 페이지 버튼 출처는 이것뿐이다. */
  purchaseLinks: AlbumLink[];
}

/** 어드민 폼 채우기용 VocaDB 앨범 상세. */
export interface AlbumDetail {
  vocadbId: number;
  name: string;
  artistString: string;
  coverUrl: string | null;
  releaseYear: number | null;
  releaseDate: string | null;
  discType: string;
  genres: string[];
  vocalists: string[];
  producers: string[];
  tracks: AlbumTrack[];
  /** 폼 선택지 후보 (참조·비활성 제외 전부, 분류 포함). */
  purchaseLinks: AlbumLinkCandidate[];
}

interface VocaDbAlbumResponse {
  id: number;
  name: string;
  artistString?: string;
  discType?: string;
  ratingAverage?: number;
  releaseDate?: { year?: number; month?: number; day?: number; isEmpty?: boolean } | null;
  mainPicture?: { urlOriginal?: string } | null;
  artists?: AlbumArtistEntry[];
  tags?: AlbumTagEntry[];
  tracks?: Array<{
    name: string;
    song?: { artistString?: string; lengthSeconds?: number } | null;
  }>;
  webLinks?: Array<{
    category: string;
    description: string;
    url: string;
    disabled?: boolean;
  }>;
}

const VOCADB_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'vocaloid.me/1.0 (+https://vocaloid.me)',
};

/**
 * VocaDB 앨범 단건 조회.
 *
 * 캐시는 바깥 unstable_cache(ID별)가 담당하므로 fetch 자체는 no-store로
 * 둔다. fetch에도 revalidate 캐시를 걸면 403 같은 오류 응답이 데이터
 * 캐시에 남아, 태그 무효화와 무관하게 6시간 동안 재시도(no-store)가
 * 매번 병렬로 몰리는 구조가 된다 (순서 변경 후 목록이 1~2장만 뜨던 원인).
 * Cloudflare 챌린지 등 일시 오류(403/429/5xx·네트워크)는 간격을 늘리며
 * 최대 3회까지 재시도하고, 그래도 실패하면 throw해 캐시에 남기지 않는다
 * (다음 요청에서 다시 시도). 404 같은 영구 오류만 null로 건너뛴다.
 */
async function fetchVocaDbAlbum(
  vocadbId: number,
): Promise<VocaDbAlbumResponse | null> {
  const url =
    `https://vocadb.net/api/albums/${vocadbId}` +
    '?fields=MainPicture,Artists,WebLinks,Tracks,Tags&lang=Default';

  // 일시 오류(403/429/5xx·네트워크·깨진 응답)만 공통 재시도로 다시 시도하고,
  // 404는 null, 그 외 4xx는 바로 throw한다.
  return withRetry(
    async () => {
      const res = await fetch(url, {
        headers: VOCADB_HEADERS,
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 404) return null;
      if (res.ok) {
        const data: unknown = await res.json();
        if (
          !data ||
          typeof data !== 'object' ||
          typeof (data as { name?: unknown }).name !== 'string'
        ) {
          // 형태가 깨진 응답은 실패로 취급해 캐시에 남기지 않는다.
          throw new Error(
            `VocaDB album response has unexpected shape: ${vocadbId}`,
          );
        }
        return data as VocaDbAlbumResponse;
      }
      const body = await res.text().catch(() => '');
      console.error(
        `VocaDB 앨범 조회 실패 (${vocadbId}): ${res.status} ${res.statusText}`,
        body.slice(0, 500),
      );
      const error = new Error(`VocaDB album fetch failed: ${res.status}`);
      if (!isTransientStatus(res.status)) {
        // 영구 오류는 재시도 없이 바로 실패로 처리한다.
        (error as Error & { permanent?: boolean }).permanent = true;
      }
      throw error;
    },
    [800, 2000],
    (error) =>
      !(error as Error & { permanent?: boolean })?.permanent,
  );
}

// 앨범 메타데이터는 ID별로 캐시한다. 한 앨범의 일시 실패가
// 전체 목록(빈 목록 포함)으로 6시간 캐시되는 것을 막기 위해서다.
// 태그는 큐레이션 행('voca-albums')과 분리한다: 순서·노출 같은
// 큐레이션 변경이 메타데이터 캐시까지 비워 전체 앨범을 한꺼번에
// 재조회(병렬 버스트 → Cloudflare 챌린지)하게 만들면 안 된다.
const getVocaDbAlbumDataCached = unstable_cache(
  async (vocadbId: number) => {
    const data = await fetchVocaDbAlbum(vocadbId);
    // 404(null)도 캐시하지 않는다. 앨범이 뒤늦게 등록돼도 바로 보인다.
    if (!data) throw new EmptyCacheResultError('voca-album-data');
    return data;
  },
  // v2: fetch 캐시와 겹치던 v1 항목을 버리고 태그를 분리한다.
  ['voca-album-data-v4'],
  { revalidate: 21600, tags: ['voca-album-data'] },
);

/**
 * 목록 표시용 조회. 직접 등록 앨범(ID 없음)·404·조회 실패는 빈 응답으로
 * 돌려줘, mapAlbum이 수정본 저장값으로 표시하게 한다 (수정본도 없으면
 * 제목이 비어 건너뛴다). 실패는 캐시 밖에 있어 다음 요청에서 재시도된다.
 */
async function getVocaDbAlbumData(
  vocadbId: number | null,
): Promise<VocaDbAlbumResponse> {
  if (vocadbId == null) return { id: 0, name: '' };
  try {
    return (await getVocaDbAlbumDataCached(vocadbId)) ?? { id: 0, name: '' };
  } catch (error) {
    if (!isEmptyCacheResultError(error)) {
      console.error('앨범 메타데이터 조회 실패 (수정본 폴백):', error);
    }
    return { id: 0, name: '' };
  }
}

/**
 * VocaDB 앨범명·아티스트만 조회한다 (휴지통·감사 로그 라벨용).
 * 실패하면 null을 돌려 호출부가 ID 표기로 폴백하게 한다.
 */
export async function getVocaDbAlbumName(
  vocadbId: number,
): Promise<{ name: string; artistString: string } | null> {
  try {
    const data = await getVocaDbAlbumData(vocadbId);
    return data.name
      ? {
          name: data.name,
          artistString: resolveAlbumArtist({
            artistString: data.artistString,
            artists: data.artists,
            albumName: data.name,
          }),
        }
      : null;
  } catch {
    return null;
  }
}

function parseStoredTracks(value: unknown): AlbumTrack[] | null {
  if (!Array.isArray(value)) return null;
  const tracks: AlbumTrack[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const track = item as Record<string, unknown>;
    if (typeof track.name !== 'string' || !track.name) continue;
    tracks.push({
      name: track.name,
      artistString:
        typeof track.artistString === 'string' ? track.artistString : '',
      lengthSeconds:
        typeof track.lengthSeconds === 'number' ? track.lengthSeconds : null,
    });
  }
  return tracks;
}

function parseStoredLinks(value: unknown): AlbumLink[] {
  if (!Array.isArray(value)) return [];
  const links: AlbumLink[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const link = item as Record<string, unknown>;
    if (
      typeof link.description === 'string' &&
      link.description &&
      typeof link.url === 'string' &&
      /^https?:\/\//.test(link.url)
    ) {
      links.push({ description: link.description, url: link.url });
    }
  }
  // 저장 순서와 무관하게 유명 스트리밍부터 보이도록 표시 순서를 맞춘다.
  return sortAlbumLinks(links.slice(0, 10));
}

function formatReleaseDate(
  value: { year?: number; month?: number; day?: number; isEmpty?: boolean } | null | undefined,
): string | null {
  if (!value || value.isEmpty || !value.year || !value.month || !value.day) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.year}-${pad(value.month)}-${pad(value.day)}`;
}

function storedReleaseDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function vocaDbTracks(data: VocaDbAlbumResponse): AlbumTrack[] {
  return (Array.isArray(data.tracks) ? data.tracks : []).map((track) => ({
    name: track.name,
    artistString: track.song?.artistString ?? '',
    lengthSeconds: track.song?.lengthSeconds ?? null,
  }));
}

/**
 * VocaDB 웹링크 후보. 참조(Reference)와 비활성만 빼고 전부 폼
 * 선택지로 넘긴다. Commercial에는 BOOTH·Amazon 같은 구매처뿐 아니라
 * Spotify·KKBOX·AWA·Deezer 같은 스트리밍도 섞여 있어(실제 API 응답
 * 확인) 분류 라벨을 '구매·스트리밍'으로 맞춘다.
 */
function vocaDbLinkCandidates(
  data: VocaDbAlbumResponse,
): AlbumLinkCandidate[] {
  return selectAlbumLinkCandidates(data.webLinks);
}

/**
 * 어드민 폼 채우기용 VocaDB 앨범 상세 조회.
 * 없거나(404) 조회 실패면 null을 돌려 폼이 기존 값으로 열리게 한다.
 */
export async function getVocaDbAlbumDetail(
  vocadbId: number,
): Promise<AlbumDetail | null> {
  try {
    const data = await getVocaDbAlbumData(vocadbId);
    if (!data.name) return null;
    return {
      vocadbId,
      name: data.name,
      artistString: resolveAlbumArtist({
        artistString: data.artistString,
        artists: data.artists,
        albumName: data.name,
      }),
      discType: discTypeLabel(data.discType),
      genres: albumGenres(data.tags),
      vocalists: albumVocalists(data.artists),
      producers: albumProducers(data.artists),
      coverUrl: data.mainPicture?.urlOriginal ?? null,
      releaseYear:
        data.releaseDate && !data.releaseDate.isEmpty
          ? (data.releaseDate.year ?? null)
          : null,
      releaseDate: formatReleaseDate(data.releaseDate),
      tracks: vocaDbTracks(data),
      purchaseLinks: vocaDbLinkCandidates(data),
    };
  } catch {
    return null;
  }
}

function mapAlbum(
  row: VocaAlbumRow,
  data: VocaDbAlbumResponse | null,
): CuratedAlbum | null {
  // 수정본 제목이 있으면 VocaDB 조회가 실패해도 저장된 값으로 표시한다.
  const name = row.title?.trim() || data?.name;
  if (!name) return null;

  // 페이지 버튼은 저장된 링크만 쓴다. VocaDB 웹링크를 자동으로
  // 붙이면 폼에서 고른 것과 다른 버튼이 뜬다.
  const purchaseLinks = parseStoredLinks(row.purchase_links);

  const storedTracks = parseStoredTracks(row.tracks);
  return {
    id: row.id,
    vocadbId: row.vocadb_id,
    anchorId: albumAnchorId(row.id, row.vocadb_id),
    name,
    artistString: resolveAlbumArtist({
      stored: row.artist,
      artistString: data?.artistString,
      artists: data?.artists,
      albumName: name,
    }),
    // 저장값(쉼표 구분)이 있으면 그 값을, 없으면 VocaDB 값을 표시한다.
    producers: parseNameList(row.producers).length
      ? parseNameList(row.producers)
      : albumProducers(data?.artists),
    genres: parseNameList(row.genres).length
      ? parseNameList(row.genres)
      : albumGenres(data?.tags),
    vocalists: parseNameList(row.vocalists).length
      ? parseNameList(row.vocalists)
      : albumVocalists(data?.artists),
    coverUrl: row.cover_url?.trim() || data?.mainPicture?.urlOriginal || null,
    releaseYear:
      row.release_year ??
      (data?.releaseDate && !data.releaseDate.isEmpty
        ? (data.releaseDate.year ?? null)
        : null),
    releaseDate:
      storedReleaseDate(row.release_date) ??
      formatReleaseDate(data?.releaseDate),
    discType: row.disc_type?.trim() || discTypeLabel(data?.discType),
    ratingAverage: data?.ratingAverage ?? null,
    comment: row.comment,
    isFeatured: row.is_featured,
    order: row.order,
    // 선택 저장된 추천 트랙이 있으면 그대로, 없으면 기존처럼 앞 3곡.
    tracks: storedTracks ?? (data ? vocaDbTracks(data).slice(0, 3) : []),
    purchaseLinks,
  };
}

// 큐레이션 행 목록만 캐시한다. DB 오류는 throw해 빈 목록이
// 캐시되지 않게 하고, 호출부에서 섹션만 숨긴다.
const getVocaAlbumRows = unstable_cache(
  async (): Promise<VocaAlbumRow[]> => {
    const delegate = getAlbumDelegate();
    if (!delegate) {
      throw new Error('Prisma 클라이언트에 vocaAlbum 모델이 없습니다.');
    }
    return assertNonEmpty(await findAlbumRows(delegate), 'voca-albums');
  },
  // v5: 프로덕션에서 빈 목록이 캐시된 v4를 버린다.
  ['voca-album-rows-v8'],
  { revalidate: false, tags: ['voca-albums'] }, // DB 행: 어드민 수정 시 무효화로만 갱신
);

export async function getVocaAlbums(): Promise<CuratedAlbum[]> {
  let rows: VocaAlbumRow[];
  try {
    rows = await getVocaAlbumRows();
  } catch (error) {
    // 마이그레이션 미적용 등: 앨범 섹션만 숨기고 페이지는 정상 표시한다.
    if (!isEmptyCacheResultError(error)) {
      console.error('앨범 큐레이션 조회 실패 (섹션 숨김):', error);
    }
    return [];
  }
  if (rows.length === 0) return [];

  // 동시 조회를 3개로 제한한다. 캐시가 비었을 때 전체 앨범을 한꺼번에
  // 병렬 조회하면 VocaDB 앞단 챌린지에 걸려 대부분 실패할 수 있다.
  // 전체 조회에는 시간 예산을 둔다: VocaDB 장애(503/524) 시 건당
  // 타임아웃+재시도가 앨범 수만큼 쌓여 빌드 정적 생성 60초 제한을
  // 넘기던 문제 방지. 예산을 넘기면 그때까지 모인 앨범만 반환하고,
  // 진행 중인 조회는 뒤에서 계속돼 성공분은 앨범별 캐시에 남는다.
  // 목록 자체는 캐시하지 않으므로 부분 결과가 6시간 고정되지 않는다.
  const BUDGET_MS = 20_000;
  const deadline = Date.now() + BUDGET_MS;
  const results: Array<PromiseSettledResult<CuratedAlbum | null>> = [];
  const concurrency = 3;
  for (let i = 0; i < rows.length; i += concurrency) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      console.error('앨범 메타데이터 조회 시간 예산 초과 (모인 앨범만 표시)');
      break;
    }
    const chunk = rows.slice(i, i + concurrency);
    const chunkPromise = Promise.allSettled(
      chunk.map(async (row) => {
        const data = await getVocaDbAlbumData(row.vocadb_id);
        // VocaDB에 없는 앨범(404)은 건너뛴다 (페이지 전체를 깨지 않음).
        return data ? mapAlbum(row, data) : null;
      }),
    );
    const settled = await Promise.race([
      chunkPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), remaining)),
    ]);
    if (settled === null) {
      console.error('앨범 메타데이터 조회 시간 예산 초과 (모인 앨범만 표시)');
      break;
    }
    results.push(...settled);
  }
  const albums: CuratedAlbum[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      if (result.value) albums.push(result.value);
    } else {
      // 일시 실패한 앨범만 빠지고, 캐시에 남지 않아 다음 요청에서 복구된다.
      console.error('앨범 메타데이터 조회 실패 (해당 앨범만 제외):', result.reason);
    }
  }
  // 예산 초과로 아직 조회하지 못한 앨범은 수정본이 있으면 그 값으로 채운다.
  for (const row of rows.slice(results.length)) {
    const album = mapAlbum(row, null);
    if (album) albums.push(album);
  }
  return albums;
}
