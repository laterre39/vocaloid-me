import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  effectivePermissions,
  hasAnyPermission,
  hasPermission,
  type AdminPermission,
} from "@/lib/permissions";

/**
 * 어드민 공통 레이아웃: 사이드바 셸 + 메뉴 개수 배지.
 * 권한 체크·리다이렉트는 각 페이지의 기존 로직을 그대로 유지한다.
 * 세션이 없거나 권한이 하나도 없으면 어드민 셸을 씌우지 않는다.
 * 그 경우 루트 레이아웃의 사이트 헤더·푸터가 그대로 유지돼
 * 접근 권한 화면이 서브페이지처럼 헤더·푸터 사이 컨텐츠 영역에 들어간다.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession(authOptions);

  if (!session || !hasAnyPermission(session.user)) {
    return <>{children}</>;
  }
  const can = (permission: AdminPermission) =>
    hasPermission(session.user, permission);

  const count = async (fn: () => Promise<number>) => {
    try {
      return await fn();
    } catch {
      return undefined;
    }
  };

  const [albums, playlists, events, news, picks, birthdays, promoPopups, communities, sites, users] =
    await Promise.all([
      can("albums")
        ? count(() =>
            (
              prisma as unknown as {
                vocaAlbum: { count: () => Promise<number> };
              }
            ).vocaAlbum.count(),
          )
        : Promise.resolve(undefined),
      can("playlists") ? count(() => prisma.vocaPlaylist.count()) : Promise.resolve(undefined),
      can("events") ? count(() => prisma.vocaEvent.count()) : Promise.resolve(undefined),
      can("news") ? count(() => prisma.vocaNews.count()) : Promise.resolve(undefined),
      can("picks") ? count(() => prisma.vocaPick.count()) : Promise.resolve(undefined),
      can("birthdays") ? count(() => prisma.vocaBirthday.count()) : Promise.resolve(undefined),
      can("promoPopups") ? count(() => prisma.vocaPromoPopup.count()) : Promise.resolve(undefined),
      can("communities") ? count(() => prisma.vocaCommunity.count()) : Promise.resolve(undefined),
      can("sites") ? count(() => prisma.vocaSite.count()) : Promise.resolve(undefined),
      can("users") ? count(() => prisma.user.count()) : Promise.resolve(undefined),
    ]);

  return (
    <AdminShell
      user={{
        name: session.user.name ?? "관리자",
        roleLabel: session.user.role === "ADMIN" ? "관리자" : "편집자",
      }}
      permissions={effectivePermissions(session.user)}
      counts={{
        albums,
        playlists,
        events,
        news,
        picks,
        birthdays,
        promoPopups,
        communities,
        sites,
        users,
      }}
    >
      {children}
    </AdminShell>
  );
}
