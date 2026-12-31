import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import PlaylistManagementClient from "@/components/PlaylistManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export default async function PlaylistManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "playlists")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/playlists");
    }
    return <AccessDenied />;
  }

  // 전체 목록은 등록 최신순. 추천 순서는 추천 노출 항목끼리만 조정한다.
  const playlists = await prisma.vocaPlaylist.findMany({
    orderBy: { id: 'desc' },
  });

  return <PlaylistManagementClient initialPlaylists={playlists} />;
}
