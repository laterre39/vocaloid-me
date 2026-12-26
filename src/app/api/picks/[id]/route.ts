import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isOptionalBoundedString,
  normalizeYouTubeVideoId,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";
import { getYouTubeVideoMeta } from "@/services/pickService";

// 영상 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const pickId = parseIntId(id);
    if (pickId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { videoId, comment } = body;

    const normalizedVideoId =
      videoId === undefined ? undefined : normalizeYouTubeVideoId(videoId);
    if (videoId !== undefined && !normalizedVideoId) {
      return NextResponse.json({ message: "올바른 유튜브 영상 ID나 링크를 입력해 주세요." }, { status: 400 });
    }
    if (!isOptionalBoundedString(comment, TEXT_LIMITS.comment)) {
      return NextResponse.json({ message: "코멘트가 너무 깁니다." }, { status: 400 });
    }

    const beforePick = await prisma.vocaPick.findUnique({ where: { id: pickId } });
    const updatedPick = await prisma.vocaPick.update({
      where: { id: pickId },
      data: {
        video_id: normalizedVideoId ?? undefined,
        comment: comment,
      },
    });

    // 데이터 캐시와 메인 페이지 캐시를 모두 갱신
    revalidateTag("voca-picks");
    revalidatePath("/");

    const meta = await getYouTubeVideoMeta(updatedPick.video_id);
    await recordAudit(session.user, "update", "picks", updatedPick.id, meta?.title ?? updatedPick.video_id, changedFieldsDetail(beforePick, updatedPick, { video_id: "영상", comment: "코멘트" }));
    return NextResponse.json({
      ...updatedPick,
      title: meta?.title ?? null,
      author: meta?.author ?? null,
    });
  } catch (error) {
    console.error("Error updating pick:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "추천곡 수정에 실패했습니다." }, { status: 500 });
  }
}

// 영상 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const pickId = parseIntId(id);
    if (pickId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("picks", [pickId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    // 데이터 캐시와 메인 페이지 캐시를 모두 갱신
    revalidateTag("voca-picks");
    revalidatePath("/");

    return NextResponse.json({ message: "추천곡 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting pick:", error);
    return NextResponse.json({ message: "추천곡 삭제에 실패했습니다." }, { status: 500 });
  }
}
