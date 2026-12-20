import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";

export default function NotFound() {
  return (
    <AuthShell>
      <div
        className="mx-auto mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[var(--surface)] text-[var(--muted)] ring-[1.5px] ring-[var(--line)]"
        aria-hidden
      >
        <FileQuestion size={26} />
      </div>
      <h1 className="mt-4 text-center text-[19px] font-bold text-[var(--ink)]">
        페이지를 찾을 수 없습니다
      </h1>
      <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[var(--muted)]">
        요청하신 페이지가 존재하지 않거나 삭제되었습니다.
        <br />
        입력하신 주소가 정확한지 다시 한번 확인해주세요.
      </p>

      <div className="mt-6">
        <Link
          href="/"
          className="flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-miku-400 bg-miku-400 px-4 py-3.5 text-[15px] font-bold text-miku-ink transition-colors hover:bg-miku-500 active:scale-[0.99]"
        >
          <Home size={18} aria-hidden />
          홈으로 돌아가기
        </Link>
      </div>
    </AuthShell>
  );
}
