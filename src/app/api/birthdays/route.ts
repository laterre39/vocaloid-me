import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isHexColor,
  isRequiredBoundedString,
  isValidDateValue,
  isValidIds,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";

// 목록 조회
export async function GET() {
  const session = await requirePermission("birthdays");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const birthdays = await prisma.vocaBirthday.findMany({
      orderBy: { date: 'asc' },
    });
    return NextResponse.json(birthdays);
  } catch (error) {
    console.error("Error fetching birthdays:", error);
    return NextResponse.json({ message: "생일 조회에 실패했습니다." }, { status: 500 });
  }
}

// 생일 정보 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("birthdays");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, date, color } = body;

    if (!name || !date || !color) {
      return NextResponse.json({ message: "필수 항목을 입력해 주세요." }, { status: 400 });
    }
    if (
      !isRequiredBoundedString(name, TEXT_LIMITS.name) ||
      !isValidDateValue(date) ||
      !isHexColor(color)
    ) {
      return NextResponse.json(
        { message: "생일 입력값이 올바르지 않습니다. 날짜와 색상(#RRGGBB)을 확인해 주세요." },
        { status: 400 },
      );
    }

    const newBirthday = await prisma.vocaBirthday.create({
      data: {
        name,
        date: new Date(date),
        color,
      },
    });

    revalidateTag("voca-birthdays");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    await recordAudit(session.user, "create", "birthdays", newBirthday.id, newBirthday.name);
    return NextResponse.json(newBirthday);
  } catch (error) {
    console.error("Error creating birthday:", error);
    return NextResponse.json({ message: "생일 등록에 실패했습니다." }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("birthdays");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("birthdays", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-birthdays");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    return NextResponse.json({ message: "생일 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting birthdays:", error);
    return NextResponse.json({ message: "생일 삭제에 실패했습니다." }, { status: 500 });
  }
}
