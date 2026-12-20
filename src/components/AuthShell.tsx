import type { ReactNode } from "react";
import { LogoMark } from "@/components/LogoMark";

/**
 * 로그인·인증 오류·접근 권한·에러/404 공용 셸.
 * 피아노롤 격자 패널 + 중앙 카드 형태를 공유한다.
 *
 * - site: 사이트 헤더·푸터 사이의 본문 영역. 자체 여백을 가져
 *   PageShell 컨테이너와 겹치지 않는다 (PageShell은 이 화면들을 감싸지 않음).
 * - admin: 어드민 본문 전체 너비 패널. 사이드바 셸 안이든, 권한이 없어
 *   셸 없이 최소 프레임만 있는 경우든 본문 영역을 채우는 배경이 된다.
 */
export function AuthShell({
  children,
  variant = "site",
}: {
  children: ReactNode;
  variant?: "site" | "admin";
}) {
  const card = (
    <div className="relative w-full max-w-md rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] px-6 py-8">
      <p className="flex items-center justify-center gap-2.5 text-xl font-extrabold tracking-tight text-[var(--ink)]">
        <LogoMark className="h-10 w-10 shrink-0" />
        <span>
          Vocaloid<span className="text-miku-500 dark:text-miku-400">.me</span>
        </span>
      </p>
      {children}
    </div>
  );

  if (variant === "admin") {
    return (
      <section className="piano-roll relative flex min-h-[calc(100dvh-190px)] w-full items-center justify-center overflow-hidden rounded-[18px] border-[1.5px] border-[var(--line)] bg-[var(--mint-band)] px-4 py-8 sm:px-6 sm:py-10">
        {card}
      </section>
    );
  }

  return (
    <section
      data-auth-shell
      className="flex min-h-[70vh] items-center justify-center px-4 py-14 sm:px-6 sm:py-20"
    >
      <div className="piano-roll relative flex w-full max-w-md justify-center overflow-hidden rounded-[18px] border-[1.5px] border-[var(--line)] bg-[var(--mint-band)] px-4 py-8 sm:px-6 sm:py-10">
        {card}
      </div>
    </section>
  );
}

/** 로그인·인증 오류 화면의 로딩 폴백. 카드 프레임 안에서 표시해 전환 시 프레임이 사라지지 않는다. */
export function AuthShellLoading() {
  return (
    <AuthShell>
      <div
        className="flex min-h-[320px] flex-col items-center justify-center"
        role="status"
        aria-label="로딩 중"
      >
        <div
          className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--line)] border-t-miku-400"
          aria-hidden
        />
        <p className="mt-4 text-center text-[13px] text-[var(--muted)]">로딩 중…</p>
      </div>
    </AuthShell>
  );
}
