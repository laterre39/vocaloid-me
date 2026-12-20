"use client";

import Link from "next/link";
import { ShieldAlert, Home, LogIn, LogOut } from "lucide-react";
import { useSession, signOut, signIn } from "next-auth/react";
import { AuthShell } from "@/components/AuthShell";

export default function AccessDenied() {
  const { data: session } = useSession();

  return (
    <AuthShell variant="admin">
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

      <div className="mt-6 space-y-2.5">
        {session ? (
          <button
            onClick={() => signOut({ callbackUrl: "/" })}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--danger)]/20 bg-[var(--danger)]/10 px-4 py-3.5 text-[15px] font-bold text-[var(--danger-ink)] transition-colors hover:bg-[var(--danger)]/20 active:scale-[0.99]"
          >
            <LogOut size={18} aria-hidden />
            로그아웃
          </button>
        ) : (
          <button
            onClick={() => signIn()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-miku-400 bg-miku-400 px-4 py-3.5 text-[15px] font-bold text-miku-ink transition-colors hover:bg-miku-500 active:scale-[0.99]"
          >
            <LogIn size={18} aria-hidden />
            로그인
          </button>
        )}
        <Link
          href="/"
          className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--line)] bg-transparent px-4 py-3.5 text-[15px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--border-hover)] hover:bg-[var(--mint-band)] active:scale-[0.99]"
        >
          <Home size={18} aria-hidden />
          홈으로
        </Link>
      </div>
    </AuthShell>
  );
}
