import { NextRequest, NextResponse } from "next/server";
import { isValidIds, prismaErrorStatus } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";
import {
  getClassicBaseDelegate,
  getClassicDelegate,
} from "@/services/classicService";
import { parseClassicInput, revalidateClassics, withClassicMeta } from "./shared";

// 목록 조회 (최신 기간 먼저, 기간 안에서는 순위순)
export async function GET() {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const delegate = getClassicDelegate();
  if (!delegate) {
    return NextResponse.json(
      { message: "명곡 랭킹 테이블이 아직 없습니다. 마이그레이션 SQL을 실행해 주세요." },
      { status: 500 },
    );
  }
  try {
    const rows = await delegate.findMany({
      orderBy: [{ year: "desc" }, { half: "desc" }, { rank: "asc" }],
    });
    return NextResponse.json(await Promise.all(rows.map(withClassicMeta)));
  } catch (error) {
    console.error("Error fetching classics:", error);
    return NextResponse.json(
      { message: "명곡 랭킹 조회에 실패했습니다. 마이그레이션 SQL 실행 여부를 확인해 주세요." },
      { status: 500 },
    );
  }
}

// 곡 등록. 같은 기간·순위 또는 같은 영상이 휴지통에 있으면 그 행을 되살린다.
export async function POST(request: NextRequest) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const delegate = getClassicDelegate();
  const baseDelegate = getClassicBaseDelegate();
  if (!delegate || !baseDelegate) {
    return NextResponse.json(
      { message: "명곡 랭킹 테이블이 아직 없습니다. 마이그레이션 SQL을 실행해 주세요." },
      { status: 500 },
    );
  }

  try {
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

    // 기간 단위 메인 노출 지정은 같은 기간 행 전체가 공유하므로
    // 새 곡도 그 기간의 지정 상태를 이어받는다.
    const periodRows = await baseDelegate.findMany({
      where: { year, half },
    });
    const activeRows = periodRows.filter((row) => !row.deleted_at);
    const isFeatured = activeRows.some((row) => row.is_featured);

    const activeConflict = activeRows.find(
      (row) => row.rank === rank || row.video_id === videoId,
    );
    if (activeConflict) {
      return NextResponse.json(
        {
          message:
            activeConflict.rank === rank
              ? `이미 ${rank}위에 등록된 곡이 있습니다.`
              : "이미 이 기간에 등록된 영상입니다.",
        },
        { status: 409 },
      );
    }

    const trashed = periodRows.find(
      (row) =>
        row.deleted_at && (row.rank === rank || row.video_id === videoId),
    );
    let saved;
    if (trashed) {
      saved = await baseDelegate.update({
        where: { id: trashed.id },
        data: {
          year,
          half,
          rank,
          video_id: videoId,
          comment,
          is_featured: isFeatured,
          // 확장 전 delegate라 deleted_at을 직접 비워 복구한다.
          ...({ deleted_at: null } as Record<string, unknown>),
        },
      });
      const meta = await withClassicMeta(saved);
      await recordAudit(
        session.user,
        "restore",
        "classics",
        saved.id,
        `${year}년 ${half === 1 ? "상반기" : "하반기"} ${rank}위 · ${meta.title ?? videoId} (재등록 복구)`,
      );
      revalidateClassics();
      return NextResponse.json(meta);
    }

    saved = await delegate.create({
      data: {
        year,
        half,
        rank,
        video_id: videoId,
        comment,
        is_featured: isFeatured,
      },
    });
    revalidateClassics();
    return NextResponse.json(await withClassicMeta(saved));
  } catch (error) {
    console.error("Error creating classic:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: "같은 기간·순위나 영상이 이미 등록돼 있는지 확인해 주세요." },
        { status },
      );
    }
    return NextResponse.json(
      { message: "명곡 랭킹 등록에 실패했습니다. 마이그레이션 SQL 실행 여부를 확인해 주세요." },
      { status: 500 },
    );
  }
}

// 다중 삭제 (소프트 삭제)
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  try {
    const body = await request.json().catch(() => null);
    const ids = (body as { ids?: unknown } | null)?.ids;
    if (!isValidIds(ids, "int")) {
      return NextResponse.json(
        { message: "삭제할 항목을 선택해 주세요." },
        { status: 400 },
      );
    }
    const deletedCount = await softDeleteResources("classics", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json(
        { message: "항목을 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    revalidateClassics();
    return NextResponse.json({ message: "명곡 랭킹 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting classics:", error);
    return NextResponse.json(
      { message: "명곡 랭킹 삭제에 실패했습니다." },
      { status: 500 },
    );
  }
}
