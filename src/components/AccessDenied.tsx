import { getServerSession } from "next-auth";
import { ShieldAlert } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/permissions";
import { AuthShell } from "@/components/AuthShell";
import { AccessDeniedActions } from "@/components/AccessDeniedActions";

/**
 * 접근 권한 화면.
 * 권한이 하나라도 있으면 어드민 셸 본문 컨텐츠 영역 안에서,
 * 권한이 아예 없으면 사이트 헤더·푸터 사이 컨텐츠 영역에서
 * 서브페이지처럼 카드가 뜬다 (SiteChrome이 같은 기준으로 헤더·푸터를 유지).
 */
export default async function AccessDenied() {
  const session = await getServerSession(authOptions);
  const inAdminShell = hasAnyPermission(session?.user);

  return (
    <AuthShell variant={inAdminShell ? "admin" : "site"}>
      <div
        className="mx-auto mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[var(--danger)]/10 text-[var(--danger-ink)]"
        aria-hidden
      >
        <ShieldAlert size={26} />
      </div>
      <h1 className="mt-4 text-center text-[19px] font-bold text-[var(--ink)]">
        접근 권한이 없습니다
      </h1>
      <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[var(--muted)]">
        이 페이지에 접근할 수 있는 권한이 없습니다.
        <br />
        관리자 계정으로 로그인하거나 관리자에게 문의해주세요.
      </p>
      <AccessDeniedActions loggedIn={!!session} />
    </AuthShell>
  );
}
