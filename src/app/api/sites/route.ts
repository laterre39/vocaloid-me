import { NextRequest, NextResponse } from "next/server";
import prisma, { runWithSoftDeleteFallback } from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isHttpsUrl,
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
import { sortSites } from "@/lib/siteOrder";

// 목록 조회
export async function GET() {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const sites = await prisma.vocaSite.findMany({
      orderBy: [
        { order: 'asc' },
        { id: 'desc' }
      ],
    });
    return NextResponse.json(sortSites(sites));
  } catch (error) {
    console.error("Error fetching sites:", error);
    return NextResponse.json({ message: "사이트 조회에 실패했습니다." }, { status: 500 });
  }
}

// 사이트 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, url, show } = body;

    if (!name || !url) {
      return NextResponse.json({ message: "이름과 URL을 입력해 주세요." }, { status: 400 });
    }
    if (
      !isRequiredBoundedString(name, TEXT_LIMITS.name) ||
      !isHttpsUrl(url) ||
      (show !== undefined && typeof show !== "boolean")
    ) {
      return NextResponse.json(
        { message: "사이트 입력값이 올바르지 않습니다. https URL인지 확인해 주세요." },
        { status: 400 },
      );
    }

    // 푸터 노출이면 푸터 순서 맨 뒤, 전체 보기만이면 그 목록 맨 뒤에 붙인다.
    const footerExposed = show === true;
    let nextOrder: number;
    if (footerExposed) {
      nextOrder = await prisma.vocaSite.count({ where: { show: true } });
    } else {
      const lastRestSite = await prisma.vocaSite.findFirst({
        where: { show: false },
        orderBy: { order: 'desc' },
        select: { order: true },
      });
      nextOrder = (lastRestSite?.order ?? -1) + 1;
    }

    const newSite = await prisma.vocaSite.create({
      data: {
        name,
        url,
        show: footerExposed,
        order: nextOrder,
      },
    });

    revalidateTag("voca-sites");
    revalidatePath("/", "layout");

    await recordAudit(session.user, "create", "sites", newSite.id, newSite.name);
    return NextResponse.json(newSite);
  } catch (error) {
    console.error("Error creating site:", error);
    return NextResponse.json({ message: "사이트 등록에 실패했습니다." }, { status: 500 });
  }
}

// 푸터 노출 순서 일괄 변경 (PATCH)
export async function PATCH(request: NextRequest) {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { items } = body;

    if (!isValidOrderItems(items)) {
      return NextResponse.json({ message: "입력값이 올바르지 않습니다." }, { status: 400 });
    }

    // 푸터 노출 항목 전체와 정확히 일치할 때만 저장한다.
    // 조정 중에 노출 지정이 바뀌면 부분 순서가 섞이는 것을 막는다.
    const footerSites: Array<{ id: number }> =
      await prisma.vocaSite.findMany({
        where: { show: true },
        select: { id: true },
      });
    const footerIds = new Set(footerSites.map((site) => site.id));
    const itemIds = items.map((item: { id: number }) => item.id);
    if (
      itemIds.length !== footerIds.size ||
      new Set(itemIds).size !== itemIds.length ||
      itemIds.some((id: number) => !footerIds.has(id))
    ) {
      return NextResponse.json(
        {
          message:
            "푸터 노출 사이트 목록이 바뀌었습니다. 새로고침 후 다시 시도해 주세요.",
        },
        { status: 400 },
      );
    }

    await runWithSoftDeleteFallback(() =>
      prisma.$transaction(
        items.map((item: { id: number; order: number }) =>
          prisma.vocaSite.update({
            where: { id: item.id },
            data: { order: item.order },
          }),
        ),
      ),
    );

    revalidateTag("voca-sites");
    revalidatePath("/", "layout");

    await recordAudit(session.user, "update", "sites", null, `푸터 노출 순서 변경 (${items.length}건)`);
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
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("sites", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-sites");
    revalidatePath("/", "layout");

    return NextResponse.json({ message: "사이트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting sites:", error);
    return NextResponse.json({ message: "사이트 삭제에 실패했습니다." }, { status: 500 });
  }
}
