"use client";

/**
 * 어드민 셸 — 목업 구조 이식:
 * 왼쪽 사이드바(그룹·개수 배지·하단 프로필 행) + 상단바(사이트 보기·테마·로그아웃).
 * 모바일(820px 이하)에서는 사이드바가 상단 가로 스크롤 칩 메뉴로 접히고,
 * 사이트 보기·테마·프로필 칩은 헤더가 아닌 메뉴와 본문 사이 행에 둔다(로그아웃 없음).
 */

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Cake,
  Calendar,
  ChevronRight,
  Disc3,
  ExternalLink,
  LayoutGrid,
  ListMusic,
  Globe,
  Megaphone,
  Newspaper,
  PlayCircle,
  ScrollText,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { EASE_OUT } from "@/components/motion";
import { LogoMark } from "@/components/LogoMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import LogoutButton from "@/components/LogoutButton";
import { MemberAvatar } from "@/components/MemberProfileClient";
import { AdminToastViewport } from "@/components/admin/AdminToast";

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  icon: typeof LayoutGrid;
  group: string;
}

export const ADMIN_NAV: AdminNavItem[] = [
  { id: "dashboard", label: "대시보드", href: "/admin", icon: LayoutGrid, group: "메뉴" },
  { id: "picks", label: "추천곡", href: "/admin/picks", icon: PlayCircle, group: "콘텐츠" },
  { id: "classics", label: "시즌 랭킹", href: "/admin/classics", icon: Trophy, group: "콘텐츠" },
  { id: "playlists", label: "플레이리스트", href: "/admin/playlists", icon: ListMusic, group: "콘텐츠" },
  { id: "albums", label: "앨범", href: "/admin/albums", icon: Disc3, group: "콘텐츠" },
  { id: "events", label: "이벤트", href: "/admin/events", icon: Calendar, group: "콘텐츠" },
  { id: "news", label: "뉴스", href: "/admin/news", icon: Newspaper, group: "콘텐츠" },
  { id: "birthdays", label: "생일", href: "/admin/birthdays", icon: Cake, group: "콘텐츠" },
  { id: "promoPopups", label: "홍보 팝업", href: "/admin/promo-popups", icon: Megaphone, group: "콘텐츠" },
  { id: "communities", label: "커뮤니티", href: "/admin/communities", icon: Users, group: "링크" },
  { id: "sites", label: "사이트", href: "/admin/sites", icon: Globe, group: "링크" },
  { id: "users", label: "유저", href: "/admin/users", icon: ShieldCheck, group: "관리" },
  { id: "auditLogs", label: "감사 로그", href: "/admin/audit-logs", icon: ScrollText, group: "관리" },
  { id: "trash", label: "복구 관리", href: "/admin/trash", icon: Trash2, group: "관리" },
];

export interface AdminShellUser {
  name: string;
  image?: string | null;
  roleLabel: string;
  providerLabel?: string;
}

/** 사이트 보기 링크. PC 상단바에서는 라벨까지, 모바일 메뉴 아래 행에서는 아이콘만. */
function SiteViewLink({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <Link
      href="/"
      target="_blank"
      rel="noopener"
      title="사이트 보기"
      aria-label="사이트 보기"
      className={
        iconOnly
          ? "inline-flex h-10 w-10 flex-none items-center justify-center rounded-[10px] border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--ink)] transition-colors hover:border-miku-400 hover:text-[var(--accent)]"
          : "inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border-[1.5px] border-[var(--line)] bg-[var(--card)] px-3.5 text-[13.5px] font-semibold text-[var(--ink)] transition-colors hover:border-miku-400"
      }
    >
      <ExternalLink className="h-4 w-4" aria-hidden />
      {!iconOnly && <span>사이트 보기</span>}
    </Link>
  );
}

/** 어드민 본문 상단바 (PC 전용): 사이트 보기 → 다크모드 → 로그아웃 순.
 * 모바일에서는 사이트 보기·다크모드·프로필 칩을 메뉴와 본문 사이 행에 두고,
 * 로그아웃은 프로필 칩으로 들어가는 회원 정보 페이지 안에만 둔다. */
export function AdminTopBar({ showLogout = true }: { showLogout?: boolean } = {}) {
  return (
    <div className="mb-[22px] hidden items-center gap-3 min-[821px]:flex">
      <div className="flex-1" />
      <SiteViewLink />
      <ThemeToggle variant="square" />
      {showLogout && (
        <LogoutButton
          ariaLabel="로그아웃"
          title="로그아웃"
          iconSize={17}
          className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-[10px] border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--ink)] transition-colors hover:border-[var(--danger)]/40 hover:text-[var(--danger-ink)]"
        >
          <span className="sr-only">로그아웃</span>
        </LogoutButton>
      )}
    </div>
  );
}

export function AdminShell({
  user,
  counts,
  permissions,
  isAdmin,
  children,
  showLogout = true,
}: {
  user: AdminShellUser;
  counts?: Partial<Record<string, number>>;
  /** 행사 가능한 권한 목록. 없으면 전체 메뉴를 보여준다. */
  permissions?: string[];
  /** 관리자(ADMIN) 여부. 복구 관리·감사 로그 메뉴는 권한이 하나라도 있으면 보인다. */
  isAdmin?: boolean;
  children: ReactNode;
  showLogout?: boolean;
}) {
  const navItems = ADMIN_NAV.filter((item) => {
    if (item.id === "trash" || item.id === "auditLogs")
      return !!isAdmin || !permissions || permissions.length > 0;
    if (!permissions) return true;
    return item.id === "dashboard" || permissions.includes(item.id);
  });
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);

  // 모바일 가로 스크롤 칩: 현재 메뉴 칩이 보이도록 nav 내부만 스크롤
  // (scrollIntoView는 페이지 자체를 가로로 밀 수 있어 쓰지 않는다)
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    nav.scrollTo({
      left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [pathname]);

  const isActive = (item: AdminNavItem) => {
    if (item.href === "/admin") return pathname === "/admin";
    return pathname.startsWith(item.href);
  };

  let lastGroup = "";

  // content-start: 짧은 페이지에서 auto 행이 늘어나 상단 메뉴와 본문 사이가 벌어지는 것을 막는다
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] content-start bg-[var(--surface)] min-[821px]:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="flex min-w-0 max-w-full flex-col gap-1 overflow-hidden border-b-[1.5px] border-[var(--line)] bg-[var(--card)] px-4 pb-3 pt-4 min-[821px]:sticky min-[821px]:top-0 min-[821px]:h-dvh min-[821px]:overflow-visible min-[821px]:border-b-0 min-[821px]:border-r-[1.5px] min-[821px]:px-3.5 min-[821px]:py-5">
        <div className="flex min-w-0 items-center gap-2 px-2 pb-3 min-[821px]:gap-2.5 min-[821px]:pb-[18px]">
          <LogoMark className="h-9 w-9 flex-none" />
          <div className="min-w-0 shrink">
            <b className="block truncate text-base leading-[1.2] tracking-[-0.02em] text-[var(--ink)]">
              Vocaloid.me
            </b>
            <span className="block truncate text-xs text-[var(--muted)]">{user.roleLabel}</span>
          </div>
        </div>

        <nav
          ref={navRef}
          aria-label="어드민 메뉴"
          className="flex w-full min-w-0 max-w-full flex-nowrap gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[821px]:flex-col min-[821px]:gap-1 min-[821px]:overflow-visible min-[821px]:pb-0"
        >
          {navItems.map((item) => {
            const showGroup = item.group !== lastGroup;
            lastGroup = item.group;
            const active = isActive(item);
            const count = counts?.[item.id];
            const className = `relative flex min-h-10 flex-none items-center gap-2.5 whitespace-nowrap rounded-full border-[1.5px] px-[13px] py-2 text-left text-[13.5px] transition-colors min-[821px]:w-full min-[821px]:rounded-[10px] min-[821px]:border-transparent min-[821px]:px-2.5 min-[821px]:text-[14.5px] ${
              active
                ? "border-miku-400 font-bold text-miku-ink min-[821px]:border-transparent min-[821px]:text-[var(--ink)]"
                : "border-[var(--line)] font-medium text-[var(--muted)] hover:bg-[var(--hover-surface)] hover:text-[var(--ink)] min-[821px]:border-transparent"
            }`;
            const inner = (
              <>
                {active && (
                  <motion.span
                    aria-hidden
                    layoutId="admin-nav-active"
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-full bg-miku-400 min-[821px]:rounded-[10px] min-[821px]:bg-[var(--mint-chip)]"
                  />
                )}
                <item.icon
                  className={`relative h-[18px] w-[18px] flex-none ${active ? "text-miku-ink min-[821px]:text-[var(--accent)]" : ""}`}
                  aria-hidden
                />
                <span className="relative">{item.label}</span>
                {count !== undefined && (
                  <span
                    className={`relative ml-auto hidden rounded-full px-2 py-px text-[11.5px] font-bold min-[821px]:inline ${
                      active
                        ? "bg-[var(--card)] text-[var(--accent)]"
                        : "bg-[var(--surface)] text-[var(--muted)]"
                    }`}
                  >
                    <span title="전체 등록 수">{count}</span>
                  </span>
                )}
              </>
            );
            return (
              <span key={item.id} className="contents">
                {showGroup && (
                  <span className="hidden px-2.5 pb-1.5 pt-3 text-[11px] font-bold tracking-[0.08em] text-[var(--muted)] min-[821px]:block">
                    {item.group}
                  </span>
                )}
                <Link
                  href={item.href}
                  className={className}
                  aria-current={active ? "page" : undefined}
                >
                  {inner}
                </Link>
              </span>
            );
          })}
        </nav>

        {/* 모바일: 메뉴와 본문 사이 행. 헤더에 넣으면 로고·브랜드와 겹쳐 잘리므로
            사이트 보기 → 다크 토글 → 프로필 캡슐 순으로 여기 둔다.
            캡슐은 닉네임 길이에 맞는 너비까지만(상한+말줄임) 늘어난다.
            로그아웃은 넣지 않는다(회원 정보 페이지 안에만). */}
        <div className="mt-2 flex min-w-0 items-center gap-2 min-[821px]:hidden">
          <span className="flex-none">
            <SiteViewLink iconOnly />
          </span>
          <span className="flex-none">
            <ThemeToggle variant="square" />
          </span>
          <Link
            href="/admin/mypage"
            title="회원 정보 수정"
            aria-label={`${user.name} 회원 정보 수정`}
            className="flex min-w-0 max-w-[min(240px,calc(100vw-140px))] items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] py-1 pl-1 pr-2.5 transition-colors hover:border-miku-400 hover:bg-[var(--hover-surface)]"
          >
            <MemberAvatar name={user.name} image={user.image ?? null} size={30} />
            <span className="min-w-0 truncate text-[13px] font-bold text-[var(--ink)]">
              {user.name}
            </span>
            <ChevronRight className="h-4 w-4 flex-none text-[var(--muted)]" aria-hidden />
          </Link>
        </div>

        <div className="mt-auto hidden border-t border-[var(--line)] pt-3 min-[821px]:block">
          <Link
            href="/admin/mypage"
            title="회원 정보 수정"
            aria-label={`${user.name} 회원 정보 수정`}
            className="group flex items-center gap-2.5 rounded-[12px] border-[1.5px] border-transparent px-2 py-2 transition-colors hover:border-[var(--line)] hover:bg-[var(--hover-surface)]"
          >
            <MemberAvatar name={user.name} image={user.image ?? null} size={36} />
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[13.5px] leading-[1.25] text-[var(--ink)]">
                {user.name}
              </b>
              <span className="block truncate text-xs text-[var(--muted)]">
                {user.roleLabel}
                {user.providerLabel ? ` · ${user.providerLabel}` : ""}
                {" · 회원 정보"}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 flex-none text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
              aria-hidden
            />
          </Link>
        </div>
      </aside>

      <div id="admin-main-content" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1180px] px-4 pb-14 pt-5 outline-none min-[821px]:px-8 min-[821px]:pb-16 min-[821px]:pt-[26px]">
        <AdminTopBar showLogout={showLogout} />
        {children}
      </div>
      <AdminToastViewport />
    </div>
  );
}
