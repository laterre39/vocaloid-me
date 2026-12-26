import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/adminAuth";
import { getVocaDbAlbumDetail } from "@/services/albumService";

// VocaDB Cloudflare 403 방지: 서울 리전 고정 (앨범 검색과 동일).
export const preferredRegion = "icn1";

/**
 * 어드민 앨범 폼 채우기용 VocaDB 상세 조회.
 * 제목·아티스트·발매연도/일·표지·트랙 목록·구매 링크 후보를 돌려준다.
 */
export async function GET(request: NextRequest) {
  const session = await requirePermission("albums");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const vocadbId = Number(request.nextUrl.searchParams.get("vocadbId"));
  if (!Number.isInteger(vocadbId) || vocadbId <= 0 || vocadbId > 2_147_483_647) {
    return NextResponse.json(
      { message: "VocaDB 앨범 ID는 양의 정수여야 합니다." },
      { status: 400 },
    );
  }
  const detail = await getVocaDbAlbumDetail(vocadbId);
  if (!detail) {
    return NextResponse.json(
      { message: "VocaDB에서 앨범 정보를 불러오지 못했습니다." },
      { status: 502 },
    );
  }
  return NextResponse.json(detail);
}
