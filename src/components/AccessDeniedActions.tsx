"use client";

import { useState } from "react";
import Link from "next/link";
import { Home, LogIn, LogOut } from "lucide-react";
import { signOut, signIn } from "next-auth/react";

export function AccessDeniedActions({ loggedIn }: { loggedIn: boolean }) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  return (
    <div className="mt-6 space-y-2.5">
      {loggedIn ? (
        <button
          onClick={() => {
            if (isSigningOut) return;
            setIsSigningOut(true);
            void signOut({ callbackUrl: "/" }).catch(() => {
              setIsSigningOut(false);
            });
          }}
          disabled={isSigningOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--danger)]/20 bg-[var(--danger)]/10 px-4 py-3.5 text-[15px] font-bold text-[var(--danger-ink)] transition-colors hover:bg-[var(--danger)]/20 active:scale-[0.99] disabled:opacity-50"
        >
          <LogOut size={18} aria-hidden />
          {isSigningOut ? "로그아웃 중..." : "로그아웃"}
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
  );
}
