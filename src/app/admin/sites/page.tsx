import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import SiteManagementClient from "@/components/SiteManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";
import { sortSites } from "@/lib/siteOrder";

export default async function SiteManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "sites")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/sites");
    }
    return <AccessDenied />;
  }

  const sites = await prisma.vocaSite.findMany({
    orderBy: [
      { order: 'asc' },
      { id: 'desc' }
    ],
  });

  return <SiteManagementClient initialSites={sortSites(sites)} />;
}
