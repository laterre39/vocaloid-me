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
import { isMissingColumnError } from "@/lib/prismaError";
import {
  MAX_FEATURED_COMMUNITIES,
  withLegacyFeatured,
} from "@/lib/communityOrder";

const LEGACY_SELECT = {
  id: true,
  name: true,
  description: true,
  url: true,
  order: true,
} as const;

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
    const { name, description, url, isFeatured } = body;

    if (
      (name !== undefined && !isRequiredBoundedString(name, TEXT_LIMITS.name)) ||
      !isOptionalBoundedString(description, TEXT_LIMITS.description) ||
      (url !== undefined && !isHttpsUrl(url)) ||
      (isFeatured !== undefined && typeof isFeatured !== "boolean")
    ) {
      return NextResponse.json(
        { message: "커뮤니티 입력값이 올바르지 않습니다. https URL인지 확인해 주세요." },
        { status: 400 },
      );
    }

    let beforeCommunity;
    let legacyMode = false;
    try {
      beforeCommunity = await prisma.vocaCommunity.findUnique({
        where: { id: communityId },
      });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      legacyMode = true;
      const legacyList = await prisma.vocaCommunity.findMany({
        orderBy: [{ order: "asc" }, { id: "desc" }],
        select: LEGACY_SELECT,
      });
      beforeCommunity =
        withLegacyFeatured(legacyList).find(
          (community) => community.id === communityId,
        ) ?? null;
    }
    if (!beforeCommunity) {
      return NextResponse.json(
        { message: "항목을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    const nextFeatured = isFeatured ?? beforeCommunity.is_featured;
    const featuredChanged = nextFeatured !== beforeCommunity.is_featured;
    if (legacyMode && featuredChanged) {
      return NextResponse.json(
        {
          message:
            "메인 노출 지정 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.",
        },
        { status: 400 },
      );
    }

    const updateData: {
      name?: string;
      description?: string;
      url?: string;
      is_featured?: boolean;
      order?: number;
    } = {
      name,
      // description 컬럼은 null 불가라 null은 빈 문자열로, 미전송은 수정 제외로 둔다.
      description: description === undefined ? undefined : description ?? "",
      url,
      is_featured: isFeatured,
    };

    // 메인 노출을 새로 켜면 최대 개수를 확인하고 순서 맨 뒤에 붙인다.
    if (featuredChanged && nextFeatured) {
      const featuredCount = await prisma.vocaCommunity.count({
        where: { is_featured: true, id: { not: communityId } },
      });
      if (featuredCount >= MAX_FEATURED_COMMUNITIES) {
        return NextResponse.json(
          {
            message: `메인 노출 커뮤니티는 최대 ${MAX_FEATURED_COMMUNITIES}개까지만 지정할 수 있습니다. 다른 항목의 메인 노출을 끈 후 다시 시도해 주세요.`,
          },
          { status: 400 },
        );
      }
      updateData.order = featuredCount;
    }

    let updatedCommunity;
    try {
      updatedCommunity = await prisma.vocaCommunity.update({
        where: { id: communityId },
        data: updateData,
      });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      if (featuredChanged) {
        return NextResponse.json(
          {
            message:
              "메인 노출 지정 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.",
          },
          { status: 400 },
        );
      }
      const legacyData = { ...updateData };
      delete legacyData.is_featured;
      const legacy = await prisma.vocaCommunity.update({
        where: { id: communityId },
        data: legacyData,
        select: LEGACY_SELECT,
      });
      updatedCommunity = {
        ...legacy,
        is_featured: beforeCommunity.is_featured,
      };
    }

    revalidateTag("voca-communities");
    revalidatePath("/");

    await recordAudit(session.user, "update", "communities", updatedCommunity.id, updatedCommunity.name, changedFieldsDetail(beforeCommunity, updatedCommunity, { name: "이름", description: "설명", url: "URL", is_featured: { label: "메인 노출", toggle: true } }));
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
