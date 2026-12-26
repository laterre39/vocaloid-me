import { NextRequest, NextResponse } from "next/server";
import { parseIntId, prismaErrorMessage, prismaErrorStatus } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { prismaBase } from "@/lib/prisma";
import {
  getClassicDelegate,
  type ClassicDelegate,
  type VocaClassicRow,
} from "@/services/classicService";
import { parseClassicInput, revalidateClassics, withClassicMeta } from "../shared";

interface TransactionClient {
  vocaClassic: ClassicDelegate;
}

type PatchResult =
  | { status: 200; updated: VocaClassicRow; swapped: VocaClassicRow | null }
  | { status: 404 | 409; message: string };

/**
 * 곡 수정. 기간을 옮기면 옮긴 기간의 메인 노출 지정 상태를 이어받는다.
 * 같은 기간 안에서 이미 있는 순위를 고르면 그 곡과 순위를 서로 바꾼다(스왑).
 * 유니크 충돌을 피하려고 스왑은 임시 순위를 거쳐 한 트랜잭션으로 처리한다.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  if (!getClassicDelegate()) {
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
    const { year, half, rank, videoId } = parsed.input;

    const result = await (
      prismaBase as unknown as {
        $transaction: (
          fn: (tx: TransactionClient) => Promise<PatchResult>,
        ) => Promise<PatchResult>;
      }
    ).$transaction(async (tx): Promise<PatchResult> => {
      const delegate = tx.vocaClassic;
      const [current] = await delegate.findMany({ where: { id: classicId } });
      if (!current || current.deleted_at) {
        return { status: 404, message: "항목을 찾을 수 없습니다." };
      }
      const periodRows = await delegate.findMany({ where: { year, half } });
      const activeRows = periodRows.filter(
        (row) => !row.deleted_at && row.id !== classicId,
      );
      const videoConflict = activeRows.find((row) => row.video_id === videoId);
      if (videoConflict) {
        return { status: 409, message: "이미 이 기간에 등록된 영상입니다." };
      }
      const rankConflict = activeRows.find((row) => row.rank === rank);
      const samePeriod = current.year === year && current.half === half;
      const canSwap =
        rankConflict !== undefined && samePeriod && rank !== current.rank;
      if (rankConflict && !canSwap) {
        return {
          status: 409,
          message: `이미 ${rank}위에 등록된 곡이 있습니다.`,
        };
      }
      // 휴지통 행과 unique가 겹치면 수정이 막히므로 먼저 안내한다.
      const trashedConflict = periodRows.find(
        (row) =>
          row.deleted_at &&
          row.id !== classicId &&
          (row.rank === rank || row.video_id === videoId),
      );
      if (trashedConflict) {
        return {
          status: 409,
          message:
            "휴지통에 같은 기간·순위 또는 영상이 있습니다. 휴지통에서 먼저 영구 삭제하거나 복구해 주세요.",
        };
      }

      const isFeatured = samePeriod
        ? current.is_featured
        : activeRows.some((row) => row.is_featured);

      let swapped: VocaClassicRow | null = null;
      if (canSwap && rankConflict) {
        // 임시 순위(음수)로 비켜 둔 뒤 서로의 순위를 맞바꾼다.
        await delegate.update({
          where: { id: rankConflict.id },
          data: { rank: -rankConflict.id },
        });
        const updated = await delegate.update({
          where: { id: classicId },
          data: { year, half, rank, video_id: videoId, is_featured: isFeatured },
        });
        swapped = await delegate.update({
          where: { id: rankConflict.id },
          data: { rank: current.rank },
        });
        return { status: 200, updated, swapped };
      }

      const updated = await delegate.update({
        where: { id: classicId },
        data: { year, half, rank, video_id: videoId, is_featured: isFeatured },
      });
      return { status: 200, updated, swapped };
    });

    if (result.status !== 200) {
      return NextResponse.json(
        { message: result.message },
        { status: result.status },
      );
    }
    revalidateClassics();
    const meta = await withClassicMeta(result.updated);
    return NextResponse.json({
      ...meta,
      swappedWith: result.swapped
        ? await withClassicMeta(result.swapped)
        : null,
    });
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
