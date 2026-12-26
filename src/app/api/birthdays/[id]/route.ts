import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import {
  isHexColor,
  isRequiredBoundedString,
  isValidDateValue,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { softDeleteResources } from "@/lib/softDelete";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";

// 생일 정보 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("birthdays");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const birthdayId = parseIntId(id);
    if (birthdayId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { name, date, color } = body;

    if (
      (name !== undefined && !isRequiredBoundedString(name, TEXT_LIMITS.name)) ||
      (date !== undefined && !isValidDateValue(date)) ||
      (color !== undefined && !isHexColor(color))
    ) {
      return NextResponse.json(
        { message: "생일 입력값이 올바르지 않습니다. 날짜와 색상(#RRGGBB)을 확인해 주세요." },
        { status: 400 },
      );
    }

    const beforeBirthday = await prisma.vocaBirthday.findUnique({ where: { id: birthdayId } });
    const updatedBirthday = await prisma.vocaBirthday.update({
      where: { id: birthdayId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(date !== undefined ? { date: new Date(date) } : {}),
        ...(color !== undefined ? { color } : {}),
      },
    });

    revalidateTag("voca-birthdays");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    await recordAudit(session.user, "update", "birthdays", updatedBirthday.id, updatedBirthday.name, changedFieldsDetail(beforeBirthday, updatedBirthday, { name: "이름", date: "날짜", color: "색상" }));
    return NextResponse.json(updatedBirthday);
  } catch (error) {
    console.error("Error updating birthday:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "생일 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("birthdays");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const birthdayId = parseIntId(id);
    if (birthdayId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("birthdays", [birthdayId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-birthdays");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    return NextResponse.json({ message: "생일 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting birthday:", error);
    return NextResponse.json({ message: "생일 삭제에 실패했습니다." }, { status: 500 });
  }
}
