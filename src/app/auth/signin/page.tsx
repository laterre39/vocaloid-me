"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import { FaGoogle } from "react-icons/fa";
import { SiNaver } from "react-icons/si";
import { AuthShell } from "@/components/AuthShell";

function Spinner() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div
        className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--line)] border-t-miku-400"
        role="status"
        aria-label="로딩 중"
      />
    </div>
  );
}

function SignInContent() {
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/admin";

  useEffect(() => {
    if (status === "authenticated") {
      router.push(callbackUrl);
    }
  }, [status, router, callbackUrl]);

  if (status === "loading") {
    return <Spinner />;
  }

  return (
    <AuthShell>
      <h1 className="mt-6 text-center text-[19px] font-bold text-[var(--ink)]">
        관리자 로그인
      </h1>
      <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[var(--muted)]">
        등록된 에디터 계정으로 로그인하세요.
      </p>

      <div className="mt-6 space-y-2.5">
        <button
          onClick={() => signIn("google", { callbackUrl })}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border-[1.5px] border-[var(--line)] bg-[var(--bg)] px-4 py-3.5 text-[15px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--border-hover)] hover:bg-[var(--mint-band)] active:scale-[0.99]"
        >
          <FaGoogle className="text-lg text-red-500" aria-hidden />
          <span>Google로 계속하기</span>
        </button>

        <button
          onClick={() => signIn("naver", { callbackUrl })}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border-[1.5px] border-brand-naver bg-brand-naver px-4 py-3.5 text-[15px] font-bold text-white transition-colors hover:bg-brand-naver-hover active:scale-[0.99]"
        >
          <SiNaver className="text-lg" aria-hidden />
          <span>네이버로 계속하기</span>
        </button>
      </div>

      <p className="mt-5 text-center text-xs leading-relaxed text-[var(--muted)]">
        화이트리스트에 등록된 이메일만 가입할 수 있습니다.
        <br />
        등록이 필요하면 관리자에게 문의하세요.
      </p>
    </AuthShell>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <SignInContent />
    </Suspense>
  );
}
