import type { ReactNode } from "react";
import { LogoMark } from "@/components/LogoMark";
import { PageHeader } from "@/components/PageHeader";

/**
 * 로그인·인증 오류·접근 권한·에러/404 공용 셸.
 * 피아노롤 격자 패널 + 중앙 카드 형태를 공유한다.
 *
 * - site: 사이트 헤더·푸터 사이의 본문 영역. 자체 여백을 가져
 *   PageShell 컨테이너와 겹치지 않는다 (PageShell은 이 화면들을 감싸지 않음).
 * - admin: 어드민 본문 영역. 사이드바 셸 안이든, 권한이 없어 셸 없이
 *   최소 프레임만 있는 경우든 본문 흐름 안에 카드 크기 패널만 둔다.
 *   패널이 본문 전체를 채우거나 화면 높이를 지배하지 않는다.
 */
export function AuthShell({
  children,
  variant = "site",
  word,
  title,
  description,
}: {
  children: ReactNode;
  variant?: "site" | "admin";
  /** 서브페이지처럼 상단에 두는 아웃라인 워터마크 (예: LOGIN) */
  word?: string;
  title?: ReactNode;
  description?: ReactNode;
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

  const panel = (
    <div className="piano-roll relative flex w-full max-w-md justify-center overflow-hidden rounded-[18px] border-[1.5px] border-[var(--line)] bg-[var(--mint-band)] px-4 py-8 sm:px-6 sm:py-10">
      {card}
    </div>
  );

  const header = word && title ? (
    <PageHeader word={word} title={title} description={description} className="mb-8 sm:mb-10" />
  ) : null;

  if (variant === "admin") {
    return (
      <section>
        {header}
        <div className="flex justify-center">{panel}</div>
      </section>
    );
  }

  return (
    <section data-auth-shell className="site-container py-10 sm:py-14">
      {header}
      <div className="flex justify-center">{panel}</div>
    </section>
  );
}

/** 로그인·인증 오류 화면의 로딩 폴백. 카드 프레임 안에서 표시해 전환 시 프레임이 사라지지 않는다. */
export function AuthShellLoading() {
  return (
    <AuthShell word="LOGIN" title="관리자 로그인" description="등록된 에디터 계정으로 로그인하세요.">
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
