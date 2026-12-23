"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import { FaGoogle } from "react-icons/fa";
import { SiNaver } from "react-icons/si";
import { AuthShell, AuthShellLoading } from "@/components/AuthShell";
import AuthProvider from "@/components/AuthProvider";
import { sanitizeCallbackUrl } from "@/lib/validation";

function SignInContent() {
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  // 외부 URL·//evil.com 같은 값으로 로그인 후 이동하지 않게 내부 경로만 허용한다.
  const callbackUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"));

  useEffect(() => {
    if (status === "authenticated") {
      router.push(callbackUrl);
    }
  }, [status, router, callbackUrl]);

  // 세션 확인 중이거나 이미 로그인해 이동 중이면 버튼을 보여주지 않는다.
  if (status !== "unauthenticated") {
    return <AuthShellLoading />;
  }

  return (
    <AuthShell word="LOGIN" title="관리자 로그인" description="등록된 에디터 계정으로 로그인하세요.">
      <p className="text-center text-sm font-semibold text-[var(--ink)]">
        로그인 방식을 선택하세요
      </p>
      <div className="mt-5 space-y-2.5">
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
  // useSession을 쓰는 화면은 로그인 페이지뿐이라 SessionProvider를
  // 루트 레이아웃이 아닌 여기에만 둔다 (공개 페이지 next-auth 번들 제거).
  return (
    <AuthProvider>
      <Suspense fallback={<AuthShellLoading />}>
        <SignInContent />
      </Suspense>
    </AuthProvider>
  );
}
