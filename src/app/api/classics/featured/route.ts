import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/adminAuth";
import { prismaBase } from "@/lib/prisma";
import {
  classicPeriodLabel,
  isValidClassicHalf,
  isValidClassicYear,
} from "@/lib/classicPeriod";
import {
  getClassicDelegate,
  type ClassicDelegate,
} from "@/services/classicService";
import { revalidateClassics } from "../shared";

interface TransactionClient {
  vocaClassic: ClassicDelegate;
}

/**
 * 메인 노출 기간 지정. 지정 기간은 하나만 남도록
 * 전체 해제 후 해당 기간 행 전체를 지정하는 두 업데이트를
 * 한 트랜잭션으로 실행한다.
 */
export async function POST(request: NextRequest) {
  const session = await requirePermission("classics");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  if (!getClassicDelegate()) {
    return NextResponse.json(
      { message: "명곡 랭킹 테이블이 아직 없습니다. 마이그레이션 SQL을 실행해 주세요." },
      { status: 500 },
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      year?: unknown;
      half?: unknown;
    } | null;
    const year = body?.year;
    const half = body?.half;
    if (!isValidClassicYear(year) || !isValidClassicHalf(half)) {
      return NextResponse.json(
        { message: "메인에 노출할 기간을 올바르게 선택해 주세요." },
        { status: 400 },
      );
    }

    const label = classicPeriodLabel({ year, half });
    const count = await (
      prismaBase as unknown as {
        $transaction: (
          fn: (tx: TransactionClient) => Promise<number>,
        ) => Promise<number>;
      }
    ).$transaction(async (tx) => {
      const target = await tx.vocaClassic.count({
        where: { year, half, deleted_at: null },
      });
      if (target === 0) return 0;
      await tx.vocaClassic.updateMany({
        where: { is_featured: true },
        data: { is_featured: false },
      });
      const result = await tx.vocaClassic.updateMany({
        where: { year, half, deleted_at: null },
        data: { is_featured: true },
      });
      return result.count;
    });

    if (count === 0) {
      return NextResponse.json(
        { message: `${label}에 등록된 곡이 없습니다.` },
        { status: 404 },
      );
    }
    revalidateClassics();
    return NextResponse.json({
      message: `${label} 명곡 랭킹을 메인에 노출합니다.`,
      year,
      half,
    });
  } catch (error) {
    console.error("Error setting featured classic period:", error);
    return NextResponse.json(
      { message: "메인 노출 기간 지정에 실패했습니다. 마이그레이션 SQL 실행 여부를 확인해 주세요." },
      { status: 500 },
    );
  }
}
