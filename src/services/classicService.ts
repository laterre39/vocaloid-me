import prisma, { prismaBase } from "@/lib/prisma";
import { isMissingTableError } from "@/lib/prismaError";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";
import { getYouTubeVideoMetaOrThrow } from "@/services/pickService";
import {
  classicPeriodKey,
  compareClassicPeriodsDesc,
  type ClassicPeriod,
} from "@/lib/classicPeriod";

/**
 * 시즌 랭킹 큐레이션.
 * DB(voca_classic)에는 기간(연도·상하반기)·순위·유튜브 ID와
 * 기간 단위 메인 노출 지정(is_featured, 같은 기간 행 전체에 동일하게
 * 유지)을 저장하고, 곡 제목·채널명은 유튜브 oEmbed로 조회한다.
 * 마이그레이션 SQL 실행 전에는 테이블이 없어 조회가 실패하므로
 * 공개 조회는 빈 목록으로 떨어뜨려 메인·음악 페이지가 깨지지 않게 한다.
 * Prisma 클라이언트 생성 전에도 타입 검사가 깨지지 않도록 delegate를
 * 최소 인터페이스로 캐스팅해 접근한다 (albumService와 동일 패턴).
 */

export interface VocaClassicRow {
  id: number;
  year: number;
  half: number;
  rank: number;
  video_id: string;
  is_featured: boolean;
  deleted_at?: Date | null;
}

export interface ClassicDelegate {
  findMany: (args: {
    where?: Record<string, unknown>;
    orderBy?: Array<Record<string, "asc" | "desc">>;
  }) => Promise<VocaClassicRow[]>;
  create: (args: {
    data: {
      year: number;
      half: number;
      rank: number;
      video_id: string;
      is_featured: boolean;
    };
  }) => Promise<VocaClassicRow>;
  update: (args: {
    where: { id: number };
    data: Partial<{
      year: number;
      half: number;
      rank: number;
      video_id: string;
      is_featured: boolean;
    }>;
  }) => Promise<VocaClassicRow>;
  updateMany: (args: {
    where: Record<string, unknown>;
    data: { is_featured: boolean };
  }) => Promise<{ count: number }>;
  count: (args?: { where?: Record<string, unknown> }) => Promise<number>;
}

export function getClassicDelegate(): ClassicDelegate | null {
  const delegate = (
    prisma as unknown as { vocaClassic?: ClassicDelegate }
  ).vocaClassic;
  return delegate ?? null;
}

/** 휴지통 행까지 봐야 하는 어드민 등록(재등록 복구)용 확장 전 delegate. */
export function getClassicBaseDelegate(): ClassicDelegate | null {
  const delegate = (
    prismaBase as unknown as { vocaClassic?: ClassicDelegate }
  ).vocaClassic;
  return delegate ?? null;
}

export interface ClassicSong {
  id: number;
  rank: number;
  videoId: string;
  title: string;
  author: string;
}

export interface ClassicRankingPeriod extends ClassicPeriod {
  key: string;
  /** 메인 노출로 지정된 기간인지 */
  isFeatured: boolean;
  songs: ClassicSong[];
}

async function loadClassicRankings(): Promise<ClassicRankingPeriod[]> {
  const delegate = getClassicDelegate();
  if (!delegate) return [];
  let rows: VocaClassicRow[];
  try {
    rows = await delegate.findMany({
      orderBy: [{ year: "desc" }, { half: "desc" }, { rank: "asc" }],
    });
  } catch (error) {
    // 테이블이 아직 없을 때(SQL 미실행)만 빈 목록으로 둔다.
    // 연결 타임아웃 등 일시 장애는 throw해 기존 캐시를 교체하지 않는다.
    if (!isMissingTableError(error)) throw error;
    console.error("시즌 랭킹 테이블 없음 (SQL 미실행):", error);
    return [];
  }

  const byPeriod = new Map<string, VocaClassicRow[]>();
  for (const row of rows) {
    const key = classicPeriodKey({ year: row.year, half: row.half as 1 | 2 });
    const list = byPeriod.get(key) ?? [];
    list.push(row);
    byPeriod.set(key, list);
  }

  const periods = await Promise.all(
    [...byPeriod.values()].map(async (periodRows) => {
      const first = periodRows[0];
      const period: ClassicPeriod = {
        year: first.year,
        half: first.half as 1 | 2,
      };
      const songs = await Promise.all(
        periodRows.map(async (row): Promise<ClassicSong> => {
          // 일시 실패는 throw해 제목 없는 목록이 캐시로 교체되지 않게 한다.
          const meta = await getYouTubeVideoMetaOrThrow(row.video_id);
          return {
            id: row.id,
            rank: row.rank,
            videoId: row.video_id,
            title: meta?.title ?? row.video_id,
            author: meta?.author ?? "",
          };
        }),
      );
      return {
        ...period,
        key: classicPeriodKey(period),
        isFeatured: periodRows.some((row) => row.is_featured),
        songs,
      } satisfies ClassicRankingPeriod;
    }),
  );
  periods.sort(compareClassicPeriodsDesc);
  return periods;
}

/** 전체 기간 시즌 랭킹 (최신 기간 먼저). 6시간 캐시, 어드민 변경 시 태그 무효화. */
const loadClassicRankingsCached = unstable_cache(
  async () => {
    const periods = await loadClassicRankings();
    // SQL로 직접 넣은 데이터가 빈 캐시에 가려지지 않게 빈 결과는 캐시하지 않는다.
    return assertNonEmpty(periods, "classic-rankings");
  },
  // v3: 메타데이터 일시 실패로 제목이 비었던 v2 캐시를 버린다.
  ["voca-classics-list-v4"],
  { revalidate: 21600, tags: ["voca-classics"] },
);

export async function getClassicRankings(): Promise<ClassicRankingPeriod[]> {
  try {
    return await loadClassicRankingsCached();
  } catch {
    return [];
  }
}

/**
 * 메인 노출 기간: 어드민이 지정한 기간이 있으면 그 기간,
 * 없으면 최신 기간. 등록된 곡이 없으면 null.
 */
export function pickFeaturedClassicPeriod(
  periods: ClassicRankingPeriod[],
): ClassicRankingPeriod | null {
  if (periods.length === 0) return null;
  return periods.find((period) => period.isFeatured) ?? periods[0];
}
