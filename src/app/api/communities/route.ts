import { NextRequest, NextResponse } from "next/server";
import prisma, { runWithSoftDeleteFallback } from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isHttpsUrl,
  isOptionalBoundedString,
  isRequiredBoundedString,
  isValidIds,
  isValidOrderItems,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";

// 목록 조회
export async function GET() {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const communities = await prisma.vocaCommunity.findMany({
      orderBy: [
        { order: 'asc' },
        { id: 'desc' }
      ],
    });
    return NextResponse.json(communities);
  } catch (error) {
    console.error("Error fetching communities:", error);
    return NextResponse.json({ message: "커뮤니티 조회에 실패했습니다." }, { status: 500 });
  }
}

// 커뮤니티 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, description, url } = body;

    if (!name || !url) {
      return NextResponse.json({ message: "이름과 URL을 입력해 주세요." }, { status: 400 });
    }
    if (
      !isRequiredBoundedString(name, TEXT_LIMITS.name) ||
      !isOptionalBoundedString(description, TEXT_LIMITS.description) ||
      !isHttpsUrl(url)
    ) {
      return NextResponse.json(
        { message: "커뮤니티 입력값이 올바르지 않습니다. https URL인지 확인해 주세요." },
        { status: 400 },
      );
    }

    const lastCommunity = await prisma.vocaCommunity.findFirst({
      orderBy: { order: 'desc' },
    });
    const nextOrder = (lastCommunity?.order ?? 0) + 1;

    const newCommunity = await prisma.vocaCommunity.create({
      data: {
        name,
        description: description || "",
        url,
        order: nextOrder,
      },
    });

    revalidateTag("voca-communities");
    revalidatePath("/");

    await recordAudit(session.user, "create", "communities", newCommunity.id, newCommunity.name);
    return NextResponse.json(newCommunity);
  } catch (error) {
    console.error("Error creating community:", error);
    return NextResponse.json({ message: "커뮤니티 등록에 실패했습니다." }, { status: 500 });
  }
}

// 순서 일괄 변경 (PATCH)
export async function PATCH(request: NextRequest) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { items } = body;

    if (!isValidOrderItems(items)) {
      return NextResponse.json({ message: "입력값이 올바르지 않습니다." }, { status: 400 });
    }

    await runWithSoftDeleteFallback(() =>
      prisma.$transaction(
        items.map((item: { id: number; order: number }) =>
          prisma.vocaCommunity.update({
            where: { id: item.id },
            data: { order: item.order },
          }),
        ),
      ),
    );

    revalidateTag("voca-communities");
    revalidatePath("/");

    await recordAudit(session.user, "update", "communities", null, `순서 변경 (${items.length}건)`);
    return NextResponse.json({ message: "순서 저장이 완료됐습니다." });
  } catch (error) {
    console.error("Error updating order:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "순서 수정에 실패했습니다." }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("communities", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-communities");
    revalidatePath("/");

    return NextResponse.json({ message: "커뮤니티 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting communities:", error);
    return NextResponse.json({ message: "커뮤니티 삭제에 실패했습니다." }, { status: 500 });
  }
}
