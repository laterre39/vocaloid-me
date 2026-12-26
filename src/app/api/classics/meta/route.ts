import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/adminAuth";
import { normalizeYouTubeVideoId } from "@/lib/validation";
import { getYouTubeVideoMeta } from "@/services/pickService";

/**
 * 일괄 등록 미리보기용 제목 조회.
 * 영상 ID 목록을 받아 같은 순서로 제목·채널명을 돌려준다(실패하면 null).
 */
export async function POST(request: NextRequest) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    videoIds?: unknown;
  } | null;
  const rawIds = body?.videoIds;
  if (!Array.isArray(rawIds) || rawIds.length > 50) {
    return NextResponse.json(
      { message: "조회할 영상을 확인해 주세요." },
      { status: 400 },
    );
  }
  const metas = await Promise.all(
    rawIds.map(async (raw) => {
      const videoId = normalizeYouTubeVideoId(raw);
      if (!videoId) return null;
      const meta = await getYouTubeVideoMeta(videoId);
      return meta
        ? { videoId, title: meta.title, author: meta.author }
        : { videoId, title: null, author: null };
    }),
  );
  return NextResponse.json({ metas });
}
