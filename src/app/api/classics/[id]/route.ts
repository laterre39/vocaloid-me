import { NextRequest, NextResponse } from "next/server";
import { parseIntId, prismaErrorMessage, prismaErrorStatus } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import {
  getClassicBaseDelegate,
  getClassicDelegate,
} from "@/services/classicService";
import { parseClassicInput, revalidateClassics, withClassicMeta } from "../shared";

// 곡 수정. 기간을 옮기면 옮긴 기간의 메인 노출 지정 상태를 이어받는다.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const delegate = getClassicDelegate();
  const baseDelegate = getClassicBaseDelegate();
  if (!delegate || !baseDelegate) {
    return NextResponse.json(
      { message: "시즌 랭킹 테이블이 아직 없습니다. 마이그레이션 SQL을 실행해 주세요." },
      { status: 500 },
    );
  }

  try {
    const { id } = await params;
    const classicId = parseIntId(id);
    if (classicId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json({ message: "입력값을 확인해 주세요." }, { status: 400 });
    }
    const parsed = parseClassicInput(body);
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }
    const { year, half, rank, videoId, comment } = parsed.input;

    const periodRows = await baseDelegate.findMany({ where: { year, half } });
    const activeRows = periodRows.filter(
      (row) => !row.deleted_at && row.id !== classicId,
    );
    const conflict = activeRows.find(
      (row) => row.rank === rank || row.video_id === videoId,
    );
    if (conflict) {
      return NextResponse.json(
        {
          message:
            conflict.rank === rank
              ? `이미 ${rank}위에 등록된 곡이 있습니다.`
              : "이미 이 기간에 등록된 영상입니다.",
        },
        { status: 409 },
      );
    }
    // 휴지통 행과 unique가 겹치면 수정이 막히므로 먼저 안내한다.
    const trashedConflict = periodRows.find(
      (row) =>
        row.deleted_at &&
        row.id !== classicId &&
        (row.rank === rank || row.video_id === videoId),
    );
    if (trashedConflict) {
      return NextResponse.json(
        {
          message:
            "휴지통에 같은 기간·순위 또는 영상이 있습니다. 휴지통에서 먼저 영구 삭제하거나 복구해 주세요.",
        },
        { status: 409 },
      );
    }

    const isFeatured = activeRows.some((row) => row.is_featured);
    const updated = await delegate.update({
      where: { id: classicId },
      data: { year, half, rank, video_id: videoId, comment, is_featured: isFeatured },
    });
    revalidateClassics();
    return NextResponse.json(await withClassicMeta(updated));
  } catch (error) {
    console.error("Error updating classic:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json({ message: prismaErrorMessage(status) }, { status });
    }
    return NextResponse.json(
      { message: "시즌 랭킹 수정에 실패했습니다." },
      { status: 500 },
    );
  }
}

// 곡 삭제 (소프트 삭제)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  try {
    const { id } = await params;
    const classicId = parseIntId(id);
    if (classicId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const deletedCount = await softDeleteResources(
      "classics",
      [classicId],
      session.user,
    );
    if (deletedCount === 0) {
      return NextResponse.json(
        { message: "항목을 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    revalidateClassics();
    return NextResponse.json({ message: "시즌 랭킹 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting classic:", error);
    return NextResponse.json(
      { message: "시즌 랭킹 삭제에 실패했습니다." },
      { status: 500 },
    );
  }
}
