"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCcw, Home } from "lucide-react";
import Link from "next/link";
import { AuthShell, AuthStatusHeading } from "@/components/AuthShell";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <AuthShell word="ERROR" title="오류가 발생했습니다" description="서비스 이용 중 예상치 못한 문제가 발생했습니다. 잠시 후 다시 시도해주세요.">
      <AuthStatusHeading
        icon={<AlertTriangle size={26} />}
        iconClassName="bg-[var(--danger)]/10 text-[var(--danger-ink)]"
        heading="ERROR"
      />
      <div className="mt-6 space-y-2.5">
        <button
          onClick={reset}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-miku-400 bg-miku-400 px-4 py-3.5 text-[15px] font-bold text-miku-ink transition-colors hover:bg-miku-500 active:scale-[0.99]"
        >
          <RefreshCcw size={18} aria-hidden />
          다시 시도
        </button>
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
