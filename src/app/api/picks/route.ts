import { NextRequest, NextResponse } from "next/server";
import prisma, { wasRevived } from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isOptionalBoundedString,
  isValidIds,
  normalizeYouTubeVideoId,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";
import { getYouTubeVideoMeta } from "@/services/pickService";

// 목록 조회
export async function GET() {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const picks = await prisma.vocaPick.findMany({
      orderBy: { id: 'desc' },
    });
    return NextResponse.json(picks);
  } catch (error) {
    console.error("Error fetching picks:", error);
    return NextResponse.json({ message: "추천곡 조회에 실패했습니다." }, { status: 500 });
  }
}

// 영상 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { videoId, comment } = body;

    if (!videoId) {
      return NextResponse.json({ message: "유튜브 영상 ID나 링크를 입력해 주세요." }, { status: 400 });
    }
    const normalizedVideoId = normalizeYouTubeVideoId(videoId);
    if (!normalizedVideoId) {
      return NextResponse.json({ message: "올바른 유튜브 영상 ID나 링크를 입력해 주세요." }, { status: 400 });
    }
    if (!isOptionalBoundedString(comment, TEXT_LIMITS.comment)) {
      return NextResponse.json({ message: "코멘트가 너무 깁니다." }, { status: 400 });
    }

    const newPick = await prisma.vocaPick.create({
      data: {
        video_id: normalizedVideoId,
        comment: comment,
      },
    });

    // 데이터 캐시와 메인 페이지 캐시를 모두 갱신
    revalidateTag("voca-picks");
    revalidatePath("/");

    const meta = await getYouTubeVideoMeta(newPick.video_id);
    await recordAudit(session.user, wasRevived(newPick) ? "restore" : "create", "picks", newPick.id, meta?.title ?? newPick.video_id, wasRevived(newPick) ? "재등록 복구" : null);
    return NextResponse.json({
      ...newPick,
      title: meta?.title ?? null,
      author: meta?.author ?? null,
    });
  } catch (error) {
    console.error("Error creating pick:", error);
    // 중복 등록(P2002)은 409로 구분한다. 문구는 기존 안내 유지.
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: "추천곡 등록에 실패했습니다. 이미 등록된 영상인지 확인해 주세요." },
        { status },
      );
    }
    return NextResponse.json({ message: "추천곡 등록에 실패했습니다. 이미 등록된 영상인지 확인해 주세요." }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("picks", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    // 데이터 캐시와 메인 페이지 캐시를 모두 갱신
    revalidateTag("voca-picks");
    revalidatePath("/");

    return NextResponse.json({ message: "추천곡 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting picks:", error);
    return NextResponse.json({ message: "추천곡 삭제에 실패했습니다." }, { status: 500 });
  }
}
