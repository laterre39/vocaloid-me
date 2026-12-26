import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isHttpsUrl,
  isOptionalBoundedString,
  isRequiredBoundedString,
  isValidDateValue,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";

// 이벤트 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("events");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const eventId = parseIntId(id);
    if (eventId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { name, startDate, endDate, url, comment } = body;

    if (
      (name !== undefined && !isRequiredBoundedString(name, TEXT_LIMITS.name)) ||
      !isOptionalBoundedString(comment, TEXT_LIMITS.comment) ||
      (startDate !== undefined && !isValidDateValue(startDate)) ||
      (endDate !== undefined && !isValidDateValue(endDate)) ||
      (startDate !== undefined &&
        endDate !== undefined &&
        new Date(endDate).getTime() < new Date(startDate).getTime()) ||
      (url !== undefined && !isHttpsUrl(url))
    ) {
      return NextResponse.json({ message: "이벤트 입력값이 올바르지 않습니다. 종료일이 시작일보다 빠르지 않은지와 https URL인지 확인해 주세요." }, { status: 400 });
    }

    // 보내지 않은 필드는 기존 값을 유지한다 (undefined 날짜로 Invalid Date가
    // 만들어져 500이 나던 문제 방지).
    const beforeEvent = await prisma.vocaEvent.findUnique({ where: { id: eventId } });
    const updatedEvent = await prisma.vocaEvent.update({
      where: { id: eventId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(startDate !== undefined
          ? { start_date: new Date(startDate) }
          : {}),
        ...(endDate !== undefined ? { end_date: new Date(endDate) } : {}),
        ...(url !== undefined ? { url } : {}),
        ...(comment !== undefined ? { comment } : {}),
      },
    });

    revalidateTag("voca-events");
    revalidatePath("/");

    await recordAudit(session.user, "update", "events", updatedEvent.id, updatedEvent.name, changedFieldsDetail(beforeEvent, updatedEvent, { name: "이름", start_date: "시작일", end_date: "종료일", url: "URL", comment: "코멘트" }));
    return NextResponse.json(updatedEvent);
  } catch (error) {
    console.error("Error updating event:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "이벤트 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("events");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const eventId = parseIntId(id);
    if (eventId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("events", [eventId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-events");
    revalidatePath("/");

    return NextResponse.json({ message: "이벤트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting event:", error);
    return NextResponse.json({ message: "이벤트 삭제에 실패했습니다." }, { status: 500 });
  }
}
