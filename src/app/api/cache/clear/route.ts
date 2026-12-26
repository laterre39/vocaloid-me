import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { getCachedSession } from "@/lib/session";
import { ALL_CACHE_TAGS, CACHE_CLEAR_PATHS } from "@/lib/cacheTags";
import { recordAudit } from "@/lib/auditLog";

/**
 * 전체 캐시 비우기 (관리자 전용, 비상용).
 * 평소에는 기능별 라우트가 자기 태그만 무효화하고, 이 라우트는
 * 캐시가 꼬였을 때 모든 데이터 캐시 태그와 주요 경로를 한 번에 비운다.
 */
export async function POST() {
  const session = await getCachedSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  for (const tag of ALL_CACHE_TAGS) {
    revalidateTag(tag);
  }
  // 푸터(생일·사이트·홍보 팝업)는 모든 페이지에 들어가므로 레이아웃째 갱신한다.
  revalidatePath("/", "layout");
  for (const path of CACHE_CLEAR_PATHS) {
    revalidatePath(path);
  }

  await recordAudit(session.user, "cache-clear", "cache", null, "전체 캐시 비우기");

  return NextResponse.json({
    message: "전체 캐시를 비웠습니다.",
    tags: ALL_CACHE_TAGS.length,
  });
}
