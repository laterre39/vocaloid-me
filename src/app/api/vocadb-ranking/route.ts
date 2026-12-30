import { NextResponse } from 'next/server';
import { fetchVocaDbRanking } from '@/lib/vocadbRanking';
import { getPreviousRanks } from '@/services/rankingSnapshotService';
import { checkRateLimit } from '@/lib/rateLimit';
import { isEmptyCacheResultError } from '@/lib/emptyCacheResult';

// 라우트 자체 캐시는 걸지 않는다. 빈 응답이 라우트 캐시에 남으면 안 되고,
// 데이터 캐시(6시간)와 CDN 헤더로 충분하다.

// VocaDB 앞단 Cloudflare가 미국 리전(iad1/pdx1) 함수 IP에 403 챌린지를
// 걸어 프로덕션 랭킹이 실패했다. 챌린지가 없는 서울 리전으로 고정한다.
export const preferredRegion = 'icn1';

/**
 * period 파라미터:
 * - (기본값) / "recent": 최근 90일(2160시간) 신곡 랭킹 — 기존 호출 호환
 * - "all": 기간 제한 없는 전체 보카로곡 랭킹
 *
 * limit 파라미터: 반환 곡 수 (1~50, 기본 50).
 * 홈 위젯은 8곡만 표시하므로 limit=8로 받아 응답 크기를 줄인다.
 *
 * 각 곡에 rankChange(이전 스냅샷 대비 순위 변동, 양수=상승)와
 * isNewEntry(이전 스냅샷에 없던 곡)를 붙인다. 스냅샷이 없거나
 * 조회에 실패하면 두 필드 모두 null/false로 두고 랭킹은 정상 반환한다.
 */
export async function GET(request: Request) {
  const rateLimit = checkRateLimit(request, 'vocadb-ranking', 60, 60_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.retryAfterSeconds),
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  const searchParams = new URL(request.url).searchParams;
  const periodParam = searchParams.get('period');
  if (periodParam !== null && periodParam !== 'recent' && periodParam !== 'all') {
    return NextResponse.json(
      { message: 'period 값이 올바르지 않습니다.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const period = periodParam === 'all' ? 'all' : 'recent';

  const limitParam = searchParams.get('limit');
  let limit = 50;
  if (limitParam !== null) {
    const parsed = Number(limitParam);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      return NextResponse.json(
        { message: 'limit 값이 올바르지 않습니다.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    limit = parsed;
  }

  try {
    const [songs, previousRanks] = await Promise.all([
      fetchVocaDbRanking(period),
      getPreviousRanks(period),
    ]);

    const items = songs.slice(0, limit).map((song, index) => {
      const rank = index + 1;
      const previousRank = previousRanks?.get(song.id);
      return {
        ...song,
        rankChange:
          previousRank === undefined ? null : previousRank - rank,
        isNewEntry: previousRanks !== null && previousRank === undefined,
      };
    });

    return NextResponse.json(
      {
        lastUpdated: new Date().toISOString(),
        items,
      },
      {
        headers: {
          // 원본 데이터가 6시간 캐시이므로 CDN도 같은 주기로 캐시한다.
          'Cache-Control':
            'public, max-age=300, s-maxage=21600, stale-while-revalidate=3600',
        },
      },
    );
  } catch (error) {
    if (isEmptyCacheResultError(error)) {
      // 빈 랭킹은 CDN에도 캐시하지 않고 빈 목록으로만 표시한다.
      return NextResponse.json(
        { lastUpdated: new Date().toISOString(), items: [] },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    console.error('VocaDB API processing error:', error);
    return NextResponse.json(
      {
        message: 'VocaDB 랭킹을 불러오는 중 오류가 발생했습니다.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
