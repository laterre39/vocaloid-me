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
import { isMissingColumnError } from "@/lib/prismaError";
import {
  MAX_FEATURED_COMMUNITIES,
  sortCommunities,
  withLegacyFeatured,
} from "@/lib/communityOrder";

const LEGACY_SELECT = {
  id: true,
  name: true,
  description: true,
  url: true,
  order: true,
} as const;

const MISSING_FEATURED_COLUMN_MESSAGE =
  "메인 노출 지정 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.";

// 목록 조회
export async function GET() {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    let communities: Array<{
      id: number;
      name: string;
      description: string;
      url: string;
      order: number;
      is_featured: boolean;
    }>;
    try {
      communities = await prisma.vocaCommunity.findMany();
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      const legacy = await prisma.vocaCommunity.findMany({
        orderBy: [{ order: "asc" }, { id: "desc" }],
        select: LEGACY_SELECT,
      });
      communities = withLegacyFeatured(legacy);
    }
    return NextResponse.json(sortCommunities(communities));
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
    const { name, description, url, isFeatured } = body;

    if (!name || !url) {
      return NextResponse.json({ message: "이름과 URL을 입력해 주세요." }, { status: 400 });
    }
    if (
      !isRequiredBoundedString(name, TEXT_LIMITS.name) ||
      !isOptionalBoundedString(description, TEXT_LIMITS.description) ||
      !isHttpsUrl(url) ||
      (isFeatured !== undefined && typeof isFeatured !== "boolean")
    ) {
      return NextResponse.json(
        { message: "커뮤니티 입력값이 올바르지 않습니다. https URL인지 확인해 주세요." },
        { status: 400 },
      );
    }

    const featured = isFeatured ?? false;
    let order: number;
    if (featured) {
      // 메인 노출은 최대 6개까지만 지정할 수 있고, 새 항목은 순서 맨 뒤에 붙는다.
      let featuredCount: number;
      try {
        featuredCount = await prisma.vocaCommunity.count({
          where: { is_featured: true },
        });
      } catch (error) {
        if (!isMissingColumnError(error)) throw error;
        return NextResponse.json(
          { message: MISSING_FEATURED_COLUMN_MESSAGE },
          { status: 400 },
        );
      }
      if (featuredCount >= MAX_FEATURED_COMMUNITIES) {
        return NextResponse.json(
          {
            message: `메인 노출 커뮤니티는 최대 ${MAX_FEATURED_COMMUNITIES}개까지만 지정할 수 있습니다. 다른 항목의 메인 노출을 끈 후 다시 시도해 주세요.`,
          },
          { status: 400 },
        );
      }
      order = featuredCount;
    } else {
      const lastCommunity = await prisma.vocaCommunity.findFirst({
        orderBy: { order: "desc" },
        select: { order: true },
      });
      order = (lastCommunity?.order ?? 0) + 1;
    }

    const createData = {
      name,
      description: description || "",
      url,
      is_featured: featured,
      order,
    };
    let newCommunity;
    try {
      newCommunity = await prisma.vocaCommunity.create({ data: createData });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      if (featured) {
        return NextResponse.json(
          { message: MISSING_FEATURED_COLUMN_MESSAGE },
          { status: 400 },
        );
      }
      const legacyData = { ...createData };
      delete (legacyData as Partial<typeof createData>).is_featured;
      const legacy = await prisma.vocaCommunity.create({
        data: legacyData,
        select: LEGACY_SELECT,
      });
      newCommunity = { ...legacy, is_featured: false };
    }

    revalidateTag("voca-communities");
    revalidatePath("/");

    await recordAudit(session.user, "create", "communities", newCommunity.id, newCommunity.name);
    return NextResponse.json(newCommunity);
  } catch (error) {
    console.error("Error creating community:", error);
    return NextResponse.json({ message: "커뮤니티 등록에 실패했습니다." }, { status: 500 });
  }
}

// 메인 노출 순서 일괄 변경 (PATCH)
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

    // 메인 노출 지정 항목 전체와 정확히 일치할 때만 저장한다.
    // 조정 중에 지정이 바뀌면 부분 순서가 섞이는 것을 막는다.
    let featuredIds: Set<number>;
    try {
      const featured: Array<{ id: number }> =
        await prisma.vocaCommunity.findMany({
          where: { is_featured: true },
          select: { id: true },
        });
      featuredIds = new Set(featured.map((community) => community.id));
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      const legacy = await prisma.vocaCommunity.findMany({
        orderBy: [{ order: "asc" }, { id: "desc" }],
        select: { id: true, order: true },
      });
      featuredIds = new Set(
        withLegacyFeatured(legacy)
          .filter((community) => community.is_featured)
          .map((community) => community.id),
      );
    }
    const itemIds = items.map((item: { id: number }) => item.id);
    if (
      itemIds.length !== featuredIds.size ||
      new Set(itemIds).size !== itemIds.length ||
      itemIds.some((id: number) => !featuredIds.has(id))
    ) {
      return NextResponse.json(
        {
          message:
            "메인 노출 커뮤니티 목록이 바뀌었습니다. 새로고침 후 다시 시도해 주세요.",
        },
        { status: 400 },
      );
    }

    await runWithSoftDeleteFallback(() =>
      prisma.$transaction(
        items.map((item: { id: number; order: number }) =>
          prisma.vocaCommunity.update({
            where: { id: item.id },
            data: { order: item.order },
            select: { id: true },
          }),
        ),
      ),
    );

    revalidateTag("voca-communities");
    revalidatePath("/");

    await recordAudit(session.user, "update", "communities", null, `메인 노출 순서 변경 (${items.length}건)`);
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
