import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import CommunityManagementClient from "@/components/CommunityManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";
import { isMissingColumnError } from "@/lib/prismaError";
import {
  sortCommunities,
  withLegacyFeatured,
} from "@/lib/communityOrder";

export const metadata: Metadata = {
  title: "커뮤니티 관리",
};

export default async function CommunityManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "communities")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/communities");
    }
    return <AccessDenied />;
  }

  // 메인 노출 지정 항목이 지정 순서대로 먼저, 나머지는 최신순(더보기 순서)으로 보여준다.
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
    // is_featured 컬럼 SQL 실행 전에는 기존 순서 앞 6개를 메인 노출로 표시한다.
    if (!isMissingColumnError(error)) throw error;
    const legacy = await prisma.vocaCommunity.findMany({
      orderBy: [{ order: "asc" }, { id: "desc" }],
      select: {
        id: true,
        name: true,
        description: true,
        url: true,
        order: true,
      },
    });
    communities = withLegacyFeatured(legacy);
  }

  return (
    <CommunityManagementClient
      initialCommunities={sortCommunities(communities)}
    />
  );
}
