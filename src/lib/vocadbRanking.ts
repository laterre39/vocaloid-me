import { unstable_cache } from 'next/cache';
import { fetchWithRetry } from '@/lib/fetchWithRetry';
import { assertNonEmpty } from '@/lib/emptyCacheResult';

/**
 * VocaDB 랭킹 조회 공용 로직.
 * 랭킹 API 라우트와 스냅샷 cron이 같은 정렬·필터 결과를 쓰도록 분리했다.
 */

export type RankingPeriodKey = 'recent' | 'all';

export interface VocaDbRankingSong {
  id: number;
  name: string;
  defaultName: string;
  artistString: string;
  artists: Array<{ categories: string; name: string }>;
  thumbUrl: string;
  publishDate: string;
  songType: string;
  lengthSeconds: number;
  pvs: Array<{
    id: number;
    service: string;
    pvType: string;
    url: string;
    thumbUrl: string;
    author: string;
    disabled: boolean;
  }>;
  webLinks: Array<{
    category: string;
    description: string;
    disabled: boolean;
    url: string;
  }>;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringField(record: Record<string, unknown>, key: string): string {
  return typeof record[key] === 'string' ? record[key] : '';
}

/**
 * VocaDB 응답 곡 1건의 형태를 검증·정규화한다.
 * 필수 필드(id·곡명)가 없으면 null로 제외하고, 배열 필드는
 * 없거나 형태가 다르면 빈 배열로 맞춘다 (클라이언트 TypeError 방지).
 */
function normalizeSong(value: unknown): VocaDbRankingSong | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const name = stringField(value, 'name');
  const defaultName = stringField(value, 'defaultName') || name;
  if (typeof id !== 'number' || !Number.isInteger(id) || !defaultName) {
    return null;
  }
  const pvs = Array.isArray(value.pvs)
    ? value.pvs
        .filter(isRecord)
        .map((pv) => ({
          id: typeof pv.id === 'number' ? pv.id : 0,
          service: stringField(pv, 'service'),
          pvType: stringField(pv, 'pvType'),
          url: stringField(pv, 'url'),
          thumbUrl: stringField(pv, 'thumbUrl'),
          author: stringField(pv, 'author'),
          disabled: pv.disabled === true,
        }))
        .filter((pv) => pv.url)
    : [];
  const webLinks = Array.isArray(value.webLinks)
    ? value.webLinks
        .filter(isRecord)
        .map((link) => ({
          category: stringField(link, 'category'),
          description: stringField(link, 'description'),
          disabled: link.disabled === true,
          url: stringField(link, 'url'),
        }))
        .filter((link) => link.url)
    : [];
  const artists = Array.isArray(value.artists)
    ? value.artists
        .filter(isRecord)
        .map((artist) => ({
          categories: stringField(artist, 'categories'),
          name: stringField(artist, 'name'),
        }))
        .filter((artist) => artist.name)
    : [];
  return {
    id,
    name: name || defaultName,
    defaultName,
    artistString: stringField(value, 'artistString'),
    artists,
    thumbUrl: stringField(value, 'thumbUrl'),
    publishDate: stringField(value, 'publishDate'),
    songType: stringField(value, 'songType'),
    lengthSeconds:
      typeof value.lengthSeconds === 'number' ? value.lengthSeconds : 0,
    pvs,
    webLinks,
  };
}

/**
 * period:
 * - "recent": 최근 90일(2160시간) 신곡 랭킹
 * - "all": 기간 제한 없는 전체 보카로곡 랭킹
 * 중복 곡명 제거 + 유효 PV 필터 후 상위 50곡을 반환한다.
 */
async function loadVocaDbRanking(
  period: RankingPeriodKey,
): Promise<VocaDbRankingSong[]> {
  // VocaDB 앞단 Cloudflare가 일부 데이터센터 IP(iad1/pdx1 등)에
  // 403 챌린지를 거는 경우가 있어, 식별 가능한 UA를 보내고
  // 403/429/5xx·네트워크 오류 시 캐시를 우회해 한 번 재시도한다.
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'vocaloid.me/1.0 (+https://vocaloid.me)',
  };

  const fetchPage = async (start: number): Promise<VocaDbRankingSong[]> => {
    const apiUrl = new URL('https://vocadb.net/api/songs');
    apiUrl.searchParams.append('sort', 'RatingScore');
    if (period !== 'all') {
      apiUrl.searchParams.append('since', '2160');
    }
    apiUrl.searchParams.append('songTypes', 'Original, Remix, Remaster');
    apiUrl.searchParams.append('pvServices', 'Youtube, NicoNicoDouga');
    apiUrl.searchParams.append('fields', 'Artists, PVs, WebLinks');
    // VocaDB maxResults 상한은 100이라 페이지네이션으로 이어 받는다.
    apiUrl.searchParams.append('maxResults', '100');
    if (start > 0) apiUrl.searchParams.append('start', String(start));

    // fetch 캐시를 쓰면 빈 응답(items 0건)이 6시간 남는다. 캐시는 바깥
    // unstable_cache(빈 결과 throw)가 담당하고 fetch는 no-store로 둔다.
    const response = await fetchWithRetry(apiUrl.toString(), () => ({
      headers,
      cache: 'no-store' as const,
      signal: AbortSignal.timeout(8000),
    }));

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(
        `VocaDB API Error: ${response.status} ${response.statusText}`,
        errorBody.slice(0, 500),
      );
      throw new Error(`Failed to fetch from VocaDB: ${response.statusText}`);
    }

    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== 'object' ||
      !Array.isArray((data as { items?: unknown }).items)
    ) {
      throw new Error('VocaDB ranking response has unexpected shape');
    }
    // 형태가 깨진 곡은 전체 실패 대신 제외한다.
    return (data as { items: unknown[] }).items
      .map(normalizeSong)
      .filter((song): song is VocaDbRankingSong => song !== null);
  };

  // 신곡 랭킹은 발표일 기준 최근 90일만 남긴다.
  // since=2160은 VocaDB 등록 시점 기준이라 오래된 곡이 섞일 수 있어
  // publishDate로 다시 거르고, 50곡이 찰 때까지 다음 페이지를 받는다.
  const cutoff =
    period === 'all' ? null : Date.now() - 90 * 24 * 60 * 60 * 1000;
  const isRecent = (song: VocaDbRankingSong) => {
    if (cutoff === null) return true;
    const published = Date.parse(song.publishDate);
    return Number.isFinite(published) && published >= cutoff;
  };

  const uniqueSongs: VocaDbRankingSong[] = [];
  const seenNames = new Set<string>();
  const maxPages = period === 'all' ? 1 : 5;
  for (let page = 0; page < maxPages; page += 1) {
    const items = await fetchPage(page * 100);
    for (const song of items) {
      if (!isRecent(song)) continue;
      const normalizedName = song.defaultName.trim().toLowerCase();
      if (!seenNames.has(normalizedName)) {
        uniqueSongs.push(song);
        seenNames.add(normalizedName);
      }
    }
    const usable = uniqueSongs.filter(
      (song) => song.pvs.some((pv) => !pv.disabled),
    ).length;
    if (usable >= 50 || items.length < 100) break;
  }

  const songs = uniqueSongs
    .map((song) => ({
      ...song,
      pvs: song.pvs.filter((pv) => !pv.disabled),
    }))
    .filter((song) => song.pvs.length > 0)
    .slice(0, 50);
  // 빈 랭킹은 캐시하지 않는다. 호출부(API)는 빈 목록으로 표시한다.
  return assertNonEmpty(songs, 'vocadb-ranking');
}

/** 기간별 6시간 캐시. 빈 결과·실패는 캐시에 저장되지 않는다. */
export const fetchVocaDbRanking = unstable_cache(
  loadVocaDbRanking,
  ['vocadb-ranking-v2'],
  { revalidate: 21600, tags: ['vocadb-ranking'] },
);
