import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import PlaylistManagementClient from "@/components/PlaylistManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";
import { isMissingColumnError } from "@/lib/prismaError";

export const metadata: Metadata = {
  title: "플레이리스트 관리",
};

export default async function PlaylistManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "playlists")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/playlists");
    }
    return <AccessDenied />;
  }

  // 전체 목록은 등록 최신순. 추천 순서는 추천 노출 항목끼리만 조정한다.
  let playlists;
  try {
    playlists = await prisma.vocaPlaylist.findMany({
      orderBy: { id: 'desc' },
    });
  } catch (error) {
    // is_official 컬럼 SQL 실행 전에는 기존 항목을 공식으로 표시한다.
    if (!isMissingColumnError(error)) throw error;
    const legacy = await prisma.vocaPlaylist.findMany({
      orderBy: { id: 'desc' },
      select: {
        id: true,
        playlist_id: true,
        platform: true,
        name: true,
        description: true,
        creator: true,
        is_slider: true,
        order: true,
      },
    });
    playlists = legacy.map((playlist) => ({
      ...playlist,
      is_official: true,
    }));
  }

  return <PlaylistManagementClient initialPlaylists={playlists} />;
}
