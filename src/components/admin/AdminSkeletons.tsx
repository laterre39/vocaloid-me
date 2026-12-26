/**
 * 어드민 로딩 스켈레톤 (대시보드용 / 목록용).
 *
 * 두 스켈레톤 모두 admin/layout의 children으로 렌더링되며,
 * 권한이 있는 유저에게만 AdminShell 본문(main, max-w-1180px) 안에서 표시된다.
 * 권한이 없으면 스켈레톤 대신 접근 권한 카드가 뜬다 (AdminLoadingFrame).
 * 자체 프레임·풀스크린 레이어(min-h-screen, fixed 등)를 만들지 않는다.
 * 공개 페이지 스켈레톤과 같은 animate-pulse + 테마 토큰을 쓴다.
 */

import type { ReactNode } from "react";
import { getCachedSession } from "@/lib/session";
import AccessDenied from "@/components/AccessDenied";
import {
  hasAnyPermission,
  hasPermission,
  type AdminPermission,
} from "@/lib/permissions";

/**
 * 권한 인지형 로딩 프레임.
 *
 * loading.tsx 폴백은 페이지의 권한 판정보다 먼저 뜨므로,
 * 여기서 먼저 판정해 접근 권한 화면이 나올 유저에게는
 * 스켈레톤 대신 최종 화면과 같은 접근 권한 카드를 보여준다.
 * (소프트 내비게이션에서는 레이아웃이 다시 실행되지 않아
 *  레이아웃 게이트만으로는 이 순간 표시를 막을 수 없다.)
 * 미로그인(만료 쿠키 등)은 로그인 페이지로 이동 중이라 아무것도 그리지 않는다.
 */
export async function AdminLoadingFrame({
  children,
  requiredPermission,
}: {
  children: ReactNode;
  /** 이 화면에 필요한 권한. 대시보드는 권한 1개 이상이면 되므로 생략한다. */
  requiredPermission?: AdminPermission;
}) {
  const session = await getCachedSession();
  if (!session) return null;

  const allowed = requiredPermission
    ? hasPermission(session.user, requiredPermission)
    : hasAnyPermission(session.user);
  if (!allowed) {
    return (
      <AccessDenied
        inAdminShell={hasAnyPermission(session.user)}
        loggedIn
      />
    );
  }
  return <>{children}</>;
}

function Bar({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded bg-[var(--line-soft)] ${className}`}
      aria-hidden
    />
  );
}

/** AdminPageHead 형태의 제목 스켈레톤. 목록 화면은 우측 등록 버튼 자리 포함. */
function PageHeadSkeleton({ withAction = false }: { withAction?: boolean }) {
  return (
    <div className="mb-[18px] flex flex-wrap items-end gap-4">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="h-[9px] w-[9px] flex-none rounded-full bg-miku-400" aria-hidden />
          <Bar className="h-[27px] w-44" />
        </div>
        <Bar className="ml-[19px] mt-[9px] h-4 w-64 max-w-[70vw]" />
      </div>
      {withAction && <Bar className="ml-auto h-10 w-28 rounded-[10px]" />}
    </div>
  );
}

/** 대시보드(/admin): 제목 + 통계 카드 + 하단 패널 그리드. */
export function AdminDashboardSkeleton() {
  return (
    <div role="status" aria-label="대시보드를 불러오는 중">
      <PageHeadSkeleton />

      {/* 통계 카드 */}
      <div className="mb-[26px] grid grid-cols-2 gap-[9px] sm:gap-3 min-[1021px]:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-[15px] sm:p-[18px]"
          >
            <Bar className="h-3.5 w-16" />
            <Bar className="mt-2.5 h-7 w-12" />
            <Bar className="mt-2 h-3.5 w-20" />
          </div>
        ))}
      </div>

      {/* 빠른 등록·최근 뉴스 / 다가오는 이벤트·가까운 생일 패널 */}
      <div className="grid gap-3 min-[1021px]:grid-cols-[1.55fr_1fr]">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className={`rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-[15px] sm:p-[18px] ${i === 1 ? "flex-1" : ""}`}
            >
              <Bar className="h-5 w-28" />
              <Bar className="mt-2 h-3.5 w-48 max-w-[70%]" />
              <div className="mt-4 grid gap-2.5">
                {Array.from({ length: 3 }).map((__, j) => (
                  <Bar key={j} className="h-4 w-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              key={i}
              className={`rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-[15px] sm:p-[18px] ${i === 1 ? "flex-1" : ""}`}
            >
              <Bar className="h-5 w-28" />
              <Bar className="mt-2 h-3.5 w-40 max-w-[70%]" />
              <div className="mt-4 grid gap-2.5">
                {Array.from({ length: 3 }).map((__, j) => (
                  <Bar key={j} className="h-4 w-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 관리 화면(/admin/*): 제목 + 검색/필터 툴바 + 목록.
 * 데스크톱(821px 이상)은 표 형태, 모바일(820px 이하)은
 * AdminMobileList와 같은 컴팩트 리스트 행 형태(제목 한 줄 + 메타 두 줄)로
 * 나눠서 실제 화면과 모양이 어긋나지 않게 한다.
 */
export function AdminListSkeleton() {
  return (
    <div role="status" aria-label="관리 페이지를 불러오는 중">
      <PageHeadSkeleton withAction />

      {/* 검색·필터 툴바 (모바일: 검색 전체 너비 + 아래 칩 줄) */}
      <div className="mb-3.5 min-[821px]:hidden">
        <Bar className="h-10 w-full rounded-[10px]" />
        <div className="mt-2.5 flex items-center gap-1.5">
          <Bar className="h-9 w-16 rounded-full" />
          <Bar className="h-9 w-20 rounded-full" />
          <Bar className="ml-auto h-3.5 w-14" />
        </div>
      </div>
      {/* 검색·필터 툴바 (데스크톱) */}
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5 max-[820px]:hidden">
        <Bar className="h-10 min-w-[200px] max-w-[360px] flex-1 rounded-[10px]" />
        <Bar className="h-10 w-24 rounded-full" />
        <Bar className="h-10 w-24 rounded-full" />
      </div>

      <div className="overflow-hidden rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)]">
        {/* 모바일 전용 리스트 행 */}
        <div className="min-[821px]:hidden">
          <div className="flex items-center gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
            <Bar className="h-[18px] w-[18px] rounded-[5px]" />
            <Bar className="h-3.5 w-14" />
            <Bar className="ml-auto h-[30px] w-24 rounded-full" />
          </div>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-2.5 border-b border-[var(--line)] px-3.5 py-3 last:border-b-0"
            >
              <Bar className="h-[18px] w-[18px] flex-none rounded-[5px]" />
              <Bar className="h-10 w-14 flex-none rounded-lg" />
              <div className="min-w-0 flex-1">
                <Bar className="h-3.5 w-3/5 min-w-24" />
                <div className="mt-[5px] flex items-center gap-1.5">
                  <Bar className="h-[18px] w-14 flex-none rounded-full" />
                  <Bar className="h-3 w-24" />
                </div>
                <Bar className="mt-[5px] h-3 w-2/5 min-w-20" />
              </div>
              <Bar className="h-[34px] w-[34px] flex-none rounded-[9px]" />
            </div>
          ))}
        </div>

        {/* 데스크톱 표 */}
        <div className="max-[820px]:hidden">
          <div className="flex items-center gap-4 border-b border-[var(--line)] px-4 py-3">
            <Bar className="h-4 w-4" />
            <Bar className="h-3.5 w-24" />
            <Bar className="h-3.5 w-32" />
            <Bar className="ml-auto h-3.5 w-16" />
          </div>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 border-b border-[var(--line)] px-4 py-3.5 last:border-b-0"
            >
              <Bar className="h-4 w-4" />
              <Bar className="h-10 w-10 rounded-lg" />
              <div className="min-w-0 flex-1">
                <Bar className="h-4 w-2/5 min-w-24" />
                <Bar className="mt-1.5 h-3.5 w-1/4 min-w-16" />
              </div>
              <Bar className="h-8 w-14 rounded-lg" />
              <Bar className="h-8 w-14 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
