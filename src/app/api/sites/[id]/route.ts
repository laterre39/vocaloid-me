import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import {
  isHttpsUrl,
  isRequiredBoundedString,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { softDeleteResources } from "@/lib/softDelete";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";

// 사이트 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const siteId = parseIntId(id);
    if (siteId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { name, url, show } = body;

    if (
      (name !== undefined && !isRequiredBoundedString(name, TEXT_LIMITS.name)) ||
      (url !== undefined && !isHttpsUrl(url)) ||
      (show !== undefined && typeof show !== "boolean")
    ) {
      return NextResponse.json(
        { message: "사이트 입력값이 올바르지 않습니다. https URL인지 확인해 주세요." },
        { status: 400 },
      );
    }

    const beforeSite = await prisma.vocaSite.findUnique({ where: { id: siteId } });
    if (!beforeSite) {
      return NextResponse.json(
        { message: "항목을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    // 푸터 노출을 새로 켜면 푸터 순서 맨 뒤, 끄면 전체 보기만 목록 맨 뒤에 붙인다.
    let order: number | undefined;
    if (show !== undefined && show !== beforeSite.show) {
      if (show) {
        order = await prisma.vocaSite.count({
          where: { show: true, id: { not: siteId } },
        });
      } else {
        const lastRestSite = await prisma.vocaSite.findFirst({
          where: { show: false, id: { not: siteId } },
          orderBy: { order: "desc" },
          select: { order: true },
        });
        order = (lastRestSite?.order ?? -1) + 1;
      }
    }

    const updatedSite = await prisma.vocaSite.update({
      where: { id: siteId },
      data: {
        name,
        url,
        show,
        order,
      },
    });

    revalidateTag("voca-sites");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    await recordAudit(session.user, "update", "sites", updatedSite.id, updatedSite.name, changedFieldsDetail(beforeSite, updatedSite, { name: "이름", url: "URL", show: { label: "푸터 노출", toggle: true } }));
    return NextResponse.json(updatedSite);
  } catch (error) {
    console.error("Error updating site:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "사이트 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const siteId = parseIntId(id);
    if (siteId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("sites", [siteId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-sites");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    return NextResponse.json({ message: "사이트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting site:", error);
    return NextResponse.json({ message: "사이트 삭제에 실패했습니다." }, { status: 500 });
  }
}
