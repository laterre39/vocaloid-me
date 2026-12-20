import type { ReactNode } from "react";
import { LogoMark } from "@/components/LogoMark";

/**
 * 로그인·인증 오류 페이지 공용 셸.
 * 헤더·푸터는 사이트 레이아웃 그대로 두고, 본문 영역 안에
 * 피아노롤 격자 패널 + 중앙 카드를 배치한다.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="site-container flex min-h-[70vh] items-center justify-center py-14 sm:py-20">
      <section className="piano-roll relative w-full max-w-md overflow-hidden rounded-[18px] border-[1.5px] border-[var(--line)] bg-[var(--mint-band)] px-4 py-8 sm:px-6 sm:py-10">
        <div className="relative rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--card)] px-6 py-8">
          <p className="flex items-center justify-center gap-2.5 text-xl font-extrabold tracking-tight text-[var(--ink)]">
            <LogoMark className="h-10 w-10 shrink-0" />
            <span>
              Vocaloid<span className="text-miku-500 dark:text-miku-400">.me</span>
            </span>
          </p>
          {children}
        </div>
      </section>
    </div>
  );
}
