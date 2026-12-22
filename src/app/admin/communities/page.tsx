import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import CommunityManagementClient from "@/components/CommunityManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export default async function CommunityManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "communities")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/communities");
    }
    return <AccessDenied />;
  }

  const communities = await prisma.vocaCommunity.findMany({
    orderBy: [
      { order: 'asc' }, // 순서 기준 정렬
      { id: 'desc' }    // 같은 순서일 경우 최신순
    ],
  });

  return <CommunityManagementClient initialCommunities={communities} />;
}
