import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/adminAuth";
import { prismaBase } from "@/lib/prisma";
import { recordAudits } from "@/lib/auditLog";
import { normalizeYouTubeVideoId, prismaErrorStatus } from "@/lib/validation";
import {
  classicPeriodLabel,
  isValidClassicHalf,
  isValidClassicYear,
} from "@/lib/classicPeriod";
import {
  getClassicDelegate,
  type ClassicDelegate,
  type VocaClassicRow,
} from "@/services/classicService";
import { revalidateClassics, withClassicMeta } from "../shared";

interface TransactionClient {
  vocaClassic: ClassicDelegate;
}

interface BulkLine {
  rank: number;
  videoId: string;
}

type BulkResult =
  | { status: 200; saved: VocaClassicRow[]; restoredIds: number[] }
  | { status: 409; message: string };

/**
 * 시즌 랭킹 일괄 등록.
 * 한 기간에 시작 순위부터 순서대로 순위를 부여해 한 번에 등록한다.
 * 문제가 있는 줄이 하나라도 있으면 전체를 등록하지 않는다(부분 등록 방지).
 * 휴지통에 같은 곡/순위가 있으면 기존 재등록 패턴대로 그 행을 되살린다.
 */
export async function POST(request: NextRequest) {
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
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json({ message: "입력값을 확인해 주세요." }, { status: 400 });
    }
    const { year, half, startRank, videoIds } = body;
    if (!isValidClassicYear(year) || !isValidClassicHalf(half)) {
      return NextResponse.json(
        { message: "등록할 기간을 올바르게 선택해 주세요." },
        { status: 400 },
      );
    }
    if (
      typeof startRank !== "number" ||
      !Number.isInteger(startRank) ||
      startRank < 1 ||
      startRank > 50
    ) {
      return NextResponse.json(
        { message: "시작 순위는 1~50 사이로 입력해 주세요." },
        { status: 400 },
      );
    }
    if (!Array.isArray(videoIds) || videoIds.length === 0 || videoIds.length > 50) {
      return NextResponse.json(
        { message: "등록할 유튜브 링크를 한 줄에 하나씩 입력해 주세요." },
        { status: 400 },
      );
    }
    if (startRank + videoIds.length - 1 > 50) {
      return NextResponse.json(
        { message: "시작 순위부터 매기면 50위를 넘습니다. 곡 수나 시작 순위를 줄여 주세요." },
        { status: 400 },
      );
    }

    const lines: BulkLine[] = [];
    const seen = new Set<string>();
    for (const [index, raw] of videoIds.entries()) {
      const videoId = normalizeYouTubeVideoId(raw);
      if (!videoId) {
        return NextResponse.json(
          { message: `${index + 1}번째 줄이 올바른 유튜브 링크가 아닙니다.` },
          { status: 400 },
        );
      }
      if (seen.has(videoId)) {
        return NextResponse.json(
          { message: `${index + 1}번째 줄 영상이 목록 안에서 중복됩니다.` },
          { status: 400 },
        );
      }
      seen.add(videoId);
      lines.push({ rank: startRank + index, videoId });
    }

    const periodLabel = classicPeriodLabel({ year, half });
    const result = await (
      prismaBase as unknown as {
        $transaction: (
          fn: (tx: TransactionClient) => Promise<BulkResult>,
        ) => Promise<BulkResult>;
      }
    ).$transaction(async (tx): Promise<BulkResult> => {
      const delegate = tx.vocaClassic;
      const periodRows = await delegate.findMany({ where: { year, half } });
      const activeRows = periodRows.filter((row) => !row.deleted_at);
      const trashedRows = periodRows.filter((row) => row.deleted_at);
      const isFeatured = activeRows.some((row) => row.is_featured);

      // 먼저 전체를 검증한다. 하나라도 걸리면 아무것도 등록하지 않는다.
      const reviveByLine = new Map<number, VocaClassicRow>();
      const claimedTrashedIds = new Set<number>();
      for (const line of lines) {
        const activeConflict = activeRows.find(
          (row) => row.rank === line.rank || row.video_id === line.videoId,
        );
        if (activeConflict) {
          return {
            status: 409,
            message:
              activeConflict.rank === line.rank
                ? `${periodLabel} ${line.rank}위에 이미 등록된 곡이 있습니다.`
                : `${line.rank}위 영상이 이미 ${periodLabel}에 등록돼 있습니다.`,
          };
        }
        const trashedByRank = trashedRows.find((row) => row.rank === line.rank);
        const trashedByVideo = trashedRows.find(
          (row) => row.video_id === line.videoId,
        );
        if (
          trashedByRank &&
          trashedByVideo &&
          trashedByRank.id !== trashedByVideo.id
        ) {
          return {
            status: 409,
            message: `${line.rank}위와 영상이 휴지통의 서로 다른 항목과 겹칩니다. 휴지통에서 먼저 정리해 주세요.`,
          };
        }
        const revive = trashedByRank ?? trashedByVideo;
        if (revive) {
          if (claimedTrashedIds.has(revive.id)) {
            return {
              status: 409,
              message: "휴지통 항목이 여러 줄과 겹칩니다. 휴지통에서 먼저 정리해 주세요.",
            };
          }
          claimedTrashedIds.add(revive.id);
          reviveByLine.set(line.rank, revive);
        }
      }

      const saved: VocaClassicRow[] = [];
      const restoredIds: number[] = [];
      for (const line of lines) {
        const revive = reviveByLine.get(line.rank);
        if (revive) {
          const row = await delegate.update({
            where: { id: revive.id },
            data: {
              year,
              half,
              rank: line.rank,
              video_id: line.videoId,
              is_featured: isFeatured,
              // 확장 전 delegate라 deleted_at을 직접 비워 복구한다.
              ...({ deleted_at: null } as Record<string, unknown>),
            },
          });
          saved.push(row);
          restoredIds.push(row.id);
        } else {
          saved.push(
            await delegate.create({
              data: {
                year,
                half,
                rank: line.rank,
                video_id: line.videoId,
                is_featured: isFeatured,
              },
            }),
          );
        }
      }
      return { status: 200, saved, restoredIds };
    });

    if (result.status !== 200) {
      return NextResponse.json({ message: result.message }, { status: 409 });
    }

    const items = await Promise.all(result.saved.map(withClassicMeta));
    if (result.restoredIds.length > 0) {
      const restored = new Set(result.restoredIds);
      await recordAudits(
        items
          .filter((item) => restored.has(item.id))
          .map((item) => ({
            actor: session.user,
            action: "restore" as const,
            resource: "classics",
            resourceId: item.id,
            label: `${periodLabel} ${item.rank}위 · ${item.title ?? item.video_id} (일괄 등록 복구)`,
          })),
      );
    }
    revalidateClassics();
    return NextResponse.json({ items });
  } catch (error) {
    console.error("Error bulk creating classics:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: "같은 기간·순위나 영상이 이미 등록돼 있는지 확인해 주세요." },
        { status },
      );
    }
    return NextResponse.json(
      { message: "시즌 랭킹 일괄 등록에 실패했습니다. 마이그레이션 SQL 실행 여부를 확인해 주세요." },
      { status: 500 },
    );
  }
}
