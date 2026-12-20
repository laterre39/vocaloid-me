import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { AdminShell, AdminTopBar } from "@/components/admin/AdminShell";
import {
  effectivePermissions,
  hasAnyPermission,
  hasPermission,
  type AdminPermission,
} from "@/lib/permissions";

/**
 * 어드민 공통 레이아웃: 사이드바 셸 + 메뉴 개수 배지.
 * 권한 체크·리다이렉트는 각 페이지의 기존 로직을 그대로 유지한다.
 * 세션이 없거나 권한이 하나도 없으면 사이드바 없이, 셸 본문과 같은
 * 너비·여백·상단바를 가진 최소 프레임을 씌워 접근 권한 화면과
 * 로딩 스켈레톤이 프레임 없이 뜨지 않게 한다.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession(authOptions);

  if (!session || !hasAnyPermission(session.user)) {
    return (
      <div className="min-h-dvh bg-[var(--surface)]">
        <main className="mx-auto w-full min-w-0 max-w-[1180px] px-4 pb-14 pt-5 min-[821px]:px-8 min-[821px]:pb-16 min-[821px]:pt-[26px]">
          <AdminTopBar showLogout={false} />
          {children}
        </main>
      </div>
    );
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
