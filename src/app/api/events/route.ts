import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isHttpsUrl,
  isOptionalBoundedString,
  isRequiredBoundedString,
  isValidDateValue,
  isValidIds,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";

// 목록 조회
export async function GET() {
  const session = await requirePermission("events");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const events = await prisma.vocaEvent.findMany({
      orderBy: { start_date: 'desc' },
    });
    return NextResponse.json(events);
  } catch (error) {
    console.error("Error fetching events:", error);
    return NextResponse.json({ message: "이벤트 조회에 실패했습니다." }, { status: 500 });
  }
}

// 이벤트 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("events");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, startDate, endDate, url, comment } = body;

    if (!name || !startDate || !endDate || !url) {
      return NextResponse.json({ message: "필수 항목을 입력해 주세요." }, { status: 400 });
    }
    if (
      !isRequiredBoundedString(name, TEXT_LIMITS.name) ||
      !isOptionalBoundedString(comment, TEXT_LIMITS.comment) ||
      !isValidDateValue(startDate) ||
      !isValidDateValue(endDate) ||
      new Date(endDate).getTime() < new Date(startDate).getTime() ||
      !isHttpsUrl(url)
    ) {
      return NextResponse.json({ message: "이벤트 입력값이 올바르지 않습니다. 종료일이 시작일보다 빠르지 않은지와 https URL인지 확인해 주세요." }, { status: 400 });
    }

    const newEvent = await prisma.vocaEvent.create({
      data: {
        name,
        start_date: new Date(startDate),
        end_date: new Date(endDate),
        url,
        comment: comment || "",
      },
    });

    revalidateTag("voca-events");
    revalidatePath("/"); // 메인 페이지 갱신

    await recordAudit(session.user, "create", "events", newEvent.id, newEvent.name);
    return NextResponse.json(newEvent);
  } catch (error) {
    console.error("Error creating event:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "이벤트 등록에 실패했습니다." }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("events");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("events", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-events");
    revalidatePath("/");

    return NextResponse.json({ message: "이벤트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting events:", error);
    return NextResponse.json({ message: "이벤트 삭제에 실패했습니다." }, { status: 500 });
  }
}
