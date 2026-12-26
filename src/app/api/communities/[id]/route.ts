import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import {
  isHttpsUrl,
  isOptionalBoundedString,
  isRequiredBoundedString,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { softDeleteResources } from "@/lib/softDelete";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";

// 커뮤니티 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const communityId = parseIntId(id);
    if (communityId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { name, description, url } = body;

    if (
      (name !== undefined && !isRequiredBoundedString(name, TEXT_LIMITS.name)) ||
      !isOptionalBoundedString(description, TEXT_LIMITS.description) ||
      (url !== undefined && !isHttpsUrl(url))
    ) {
      return NextResponse.json(
        { message: "커뮤니티 입력값이 올바르지 않습니다. https URL인지 확인해 주세요." },
        { status: 400 },
      );
    }

    const beforeCommunity = await prisma.vocaCommunity.findUnique({ where: { id: communityId } });
    const updatedCommunity = await prisma.vocaCommunity.update({
      where: { id: communityId },
      data: {
        name,
        // description 컬럼은 null 불가라 null은 빈 문자열로, 미전송은 수정 제외로 둔다.
        description: description === undefined ? undefined : description ?? "",
        url,
      },
    });

    revalidateTag("voca-communities");
    revalidatePath("/");

    await recordAudit(session.user, "update", "communities", updatedCommunity.id, updatedCommunity.name, changedFieldsDetail(beforeCommunity, updatedCommunity, { name: "이름", description: "설명", url: "URL" }));
    return NextResponse.json(updatedCommunity);
  } catch (error) {
    console.error("Error updating community:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "커뮤니티 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const communityId = parseIntId(id);
    if (communityId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("communities", [communityId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-communities");
    revalidatePath("/");

    return NextResponse.json({ message: "커뮤니티 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting community:", error);
    return NextResponse.json({ message: "커뮤니티 삭제에 실패했습니다." }, { status: 500 });
  }
}
