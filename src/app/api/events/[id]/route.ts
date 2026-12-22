import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { isHttpsUrl, isValidDateValue } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";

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
    const body = await request.json();
    const { name, startDate, endDate, url, comment } = body;

    if (
      (name !== undefined && (typeof name !== "string" || !name.trim())) ||
      (startDate !== undefined && !isValidDateValue(startDate)) ||
      (endDate !== undefined && !isValidDateValue(endDate)) ||
      (startDate !== undefined &&
        endDate !== undefined &&
        new Date(endDate).getTime() < new Date(startDate).getTime()) ||
      (url !== undefined && !isHttpsUrl(url))
    ) {
      return NextResponse.json({ message: "이벤트 입력값이 올바르지 않습니다. 종료일이 시작일보다 빠르지 않은지와 https URL인지 확인해 주세요." }, { status: 400 });
    }

    const updatedEvent = await prisma.vocaEvent.update({
      where: { id: Number(id) },
      data: {
        name,
        start_date: new Date(startDate),
        end_date: new Date(endDate),
        url,
        comment,
      },
    });

    revalidateTag("voca-events");
    revalidatePath("/");

    return NextResponse.json(updatedEvent);
  } catch (error) {
    console.error("Error updating event:", error);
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

    await softDeleteResources("events", [Number(id)], session.user);

    revalidateTag("voca-events");
    revalidatePath("/");

    return NextResponse.json({ message: "이벤트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting event:", error);
    return NextResponse.json({ message: "이벤트 삭제에 실패했습니다." }, { status: 500 });
  }
}
