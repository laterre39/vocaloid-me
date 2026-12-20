"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Home, Mail, RotateCcw } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { Suspense } from "react";

function AuthErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");

  let title = "로그인 오류";
  let message = "로그인 중 알 수 없는 오류가 발생했습니다.";

  if (error === "AccessDenied") {
    title = "접근이 거부되었습니다";
    message = "등록되지 않은 이메일입니다.\n관리자에게 등록을 요청해주세요.";
  } else if (error === "NoEmail") {
    title = "이메일 정보를 받지 못했습니다";
    message =
      "로그인 계정에서 이메일 정보를 가져오지 못했습니다.\n네이버 로그인 시 이메일 제공에 동의했는지 확인한 뒤 다시 시도해주세요.";
  } else if (error === "OAuthAccountNotLinked") {
    title = "이미 가입된 이메일입니다";
    message =
      "같은 이메일로 다른 로그인 방식(Google/네이버)으로 가입된 계정이 있습니다.\n처음 가입할 때 사용한 방식으로 로그인해주세요.";
  } else if (error === "Configuration") {
    title = "설정 오류";
    message = "서버 설정에 문제가 있습니다. 관리자에게 문의해주세요.";
  } else if (error === "Verification") {
    title = "인증 오류";
    message = "인증 링크가 만료되었거나 이미 사용되었습니다.";
  }

  return (
    <AuthShell>
      <div
        className="mx-auto mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[var(--shadow-pink)]/15 text-[26px] font-extrabold text-[var(--rank-down)]"
        aria-hidden
      >
        !
      </div>
      <h1 className="mt-4 text-center text-[19px] font-bold text-[var(--ink)]">{title}</h1>
      <p className="mt-1.5 whitespace-pre-line text-center text-[13px] leading-relaxed text-[var(--muted)]">
        {message}
      </p>

      <div className="mt-6 space-y-2.5">
        <Link
          href="/auth/signin"
          className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-miku-400 bg-miku-400 px-4 py-3.5 text-[15px] font-bold text-[var(--mint-head-ink)] transition-colors hover:bg-miku-500 active:scale-[0.99]"
        >
          <RotateCcw size={18} aria-hidden />
          로그인 다시 시도
        </Link>
        <Link
          href="/"
          className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--line)] bg-transparent px-4 py-3.5 text-[15px] font-bold text-[var(--ink)] transition-colors hover:border-[var(--border-hover)] hover:bg-[var(--mint-band)] active:scale-[0.99]"
        >
          <Home size={18} aria-hidden />
          홈으로 돌아가기
        </Link>
      </div>

      <p className="mt-5 text-center">
        <a
          href="mailto:contact@vocaloid.me"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:text-[var(--accent)]"
        >
          <Mail size={14} aria-hidden />
          문의하기
        </a>
      </p>
    </AuthShell>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--muted)]">로딩 중…</div>}>
      <AuthErrorContent />
    </Suspense>
  );
}
