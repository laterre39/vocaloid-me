import { NextResponse } from "next/server";
import { getClassicRankings } from "@/services/classicService";
import { checkRateLimit } from "@/lib/rateLimit";

/**
 * 공개 시즌 랭킹 조회 (음악 페이지 시즌 탭).
 * 전체 기간을 최신 기간 먼저 반환하고, 기간 선택은 클라이언트가 한다.
 * DB 행은 어드민 수정 시 무효화되므로 CDN은 짧게만 캐시한다.
 */
export async function GET(request: Request) {
  const rateLimit = checkRateLimit(request, "classic-rankings", 60, 60_000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  try {
    const periods = await getClassicRankings();
    return NextResponse.json(
      { periods },
      {
        headers: {
          // 빈 기간 목록은 CDN에 캐시하지 않는다 (SQL 직접 입력이 바로 보이게).
          "Cache-Control":
            periods.length === 0
              ? "no-store"
              : "public, max-age=60, s-maxage=60, stale-while-revalidate=3600",
        },
      },
    );
  } catch (error) {
    console.error("Classic rankings API error:", error);
    return NextResponse.json(
      { message: "시즌 랭킹을 불러오는 중 오류가 발생했습니다." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
