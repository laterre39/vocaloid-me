import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import { getClassicDelegate } from "@/services/classicService";
import { AdminShell } from "@/components/admin/AdminShell";
import AccessDenied from "@/components/AccessDenied";
import {
  effectivePermissions,
  hasAnyPermission,
  hasPermission,
  type AdminPermission,
} from "@/lib/permissions";
import {
  OG_IMAGE,
  SITE_DESCRIPTION,
  SITE_TITLE_NAME,
  SITE_URL,
} from "@/lib/seo";

/**
 * 어드민 공통 메타데이터.
 * 브라우저 탭 제목은 각 페이지가 정하고 루트 템플릿(| VOCALOID.ME)이 붙는다.
 * OG·Twitter는 루트 설정을 상속해 이미 동작했지만, 관리 화면 링크를 공유해도
 * 관리 화면명 대신 사이트 기본 카드가 나가도록 여기서 명시한다.
 * 검색 색인은 robots.txt의 /admin 차단에 더해 메타로도 막는다.
 */
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: SITE_URL,
    title: SITE_TITLE_NAME,
    description: SITE_DESCRIPTION,
    siteName: SITE_TITLE_NAME,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE_NAME,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE.url],
    creator: "@39AREA",
  },
};

/** 관리 화면 세그먼트 → 필요한 권한. 대시보드(/admin)는 권한 1개 이상이면 된다. */
const ROUTE_PERMISSIONS: Record<string, AdminPermission> = {
  picks: "picks",
  classics: "classics",
  playlists: "playlists",
  albums: "albums",
  events: "events",
  news: "news",
  birthdays: "birthdays",
  "promo-popups": "promoPopups",
  communities: "communities",
  sites: "sites",
  users: "users",
};

/**
 * 어드민 공통 레이아웃: 권한 게이트 + 사이드바 셸 + 메뉴 개수 배지.
 *
 * 권한 판정을 페이지·스켈레톤(loading.tsx)보다 먼저 여기서 끝낸다.
 * 판정에 걸리면 children을 렌더링하지 않으므로 스켈레톤이 순간 뜨지 않는다.
 * (소프트 내비게이션에서는 레이아웃이 다시 실행되지 않을 수 있어,
 *  loading 폴백 쪽 AdminLoadingFrame도 같은 판정을 한다. 페이지 자체
 *  체크도 최종 방어선으로 그대로 유지한다.)
 *
 * - 미로그인(만료 쿠키 포함): 로그인 페이지로 바로 리다이렉트
 * - 권한이 하나도 없음: 셸 없이 접근 권한 카드 (사이트 헤더·푸터 사이 컨텐츠 영역)
 * - 일부 권한만 없음: 셸 본문 컨텐츠 영역 안에 접근 권한 카드
 * - 알 수 없는 하위 경로: 기존대로 children (404)
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const [session, headerStore] = await Promise.all([
    getCachedSession(),
    headers(),
  ]);
  const pathname = headerStore.get("x-admin-pathname") ?? "/admin";
  const segment = pathname.replace(/^\/admin\/?/, "").split("/")[0];
  const isDashboard = segment === "";
  const requiredPermission = ROUTE_PERMISSIONS[segment];
  // 복구 관리·감사 로그는 특정 기능 권한이 아니라 권한 1개 이상이면 볼 수 있다.
  const isKnownRoute =
    isDashboard ||
    requiredPermission !== undefined ||
    segment === "trash" ||
    segment === "audit-logs" ||
    segment === "mypage";

  if (!session) {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(pathname)}`);
  }

  if (isKnownRoute && !hasAnyPermission(session.user)) {
    return <AccessDenied inAdminShell={false} loggedIn />;
  }

  if (!hasAnyPermission(session.user)) {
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

  // 사이드바 프로필은 세션이 아니라 DB 유저 행을 원본으로 읽는다.
  // (회원 정보 페이지와 같은 출처라 프로필 수정이 바로 반영된다.)
  const profile = await prisma.user
    .findUnique({
      where: { id: session.user.id },
      select: { name: true, image: true },
    })
    .catch(() => null);

  const [albums, playlists, events, news, picks, classics, birthdays, promoPopups, communities, sites, users] =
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
      can("classics")
        ? count(async () => {
            const delegate = getClassicDelegate();
            if (!delegate) throw new Error("voca_classic delegate 없음");
            return delegate.count();
          })
        : Promise.resolve(undefined),
      can("birthdays") ? count(() => prisma.vocaBirthday.count()) : Promise.resolve(undefined),
      can("promoPopups") ? count(() => prisma.vocaPromoPopup.count()) : Promise.resolve(undefined),
      can("communities") ? count(() => prisma.vocaCommunity.count()) : Promise.resolve(undefined),
      can("sites") ? count(() => prisma.vocaSite.count()) : Promise.resolve(undefined),
      can("users") ? count(() => prisma.user.count()) : Promise.resolve(undefined),
    ]);

  return (
    <>
      {/* 사이트 헤더·푸터·바로가기 링크를 감춘다 (루트 레이아웃은 세션을 모른다).
          href+precedence를 주면 React 19가 head로 호이스팅해 본문보다 먼저 적용된다. */}
      <style href="admin-hide-site-chrome" precedence="default">{`[data-site-chrome],[data-site-chrome-skip]{display:none!important}`}</style>
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-miku-400 focus:px-5 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-miku-ink"
      >
        본문 바로가기
      </a>
    <AdminShell
      user={{
        name: profile?.name ?? session.user.name ?? "사용자",
        image: profile?.image ?? session.user.image ?? null,
        roleLabel: session.user.role === "ADMIN" ? "관리자" : "에디터",
      }}
      permissions={effectivePermissions(session.user)}
      isAdmin={session.user.role === "ADMIN"}
      counts={{
        albums,
        playlists,
        events,
        news,
        picks,
        classics,
        birthdays,
        promoPopups,
        communities,
        sites,
        users,
      }}
    >
      {requiredPermission && !hasPermission(session.user, requiredPermission) ? (
        <AccessDenied inAdminShell loggedIn />
      ) : (
        children
      )}
    </AdminShell>
    </>
  );
}
