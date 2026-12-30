"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { AnimatedOverlay } from "./motion";
import { useModalFocusTrap } from "@/hooks/useModalFocusTrap";

interface LogoutButtonProps {
  className?: string;
  iconSize?: number;
  children?: React.ReactNode;
  /** 아이콘만 보일 때 접근성 이름·툴팁으로 쓴다. */
  ariaLabel?: string;
  title?: string;
}

export default function LogoutButton({ className, iconSize = 16, children, ariaLabel, title }: LogoutButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const trapRef = useModalFocusTrap<HTMLDivElement>();

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsModalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isModalOpen]);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleLogout = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut({ callbackUrl: "/" });
    } catch {
      // 실패해도 버튼이 "로그아웃 중..."으로 영원히 잠기지 않게 한다.
      setIsSigningOut(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setIsModalOpen(true)} className={className} aria-label={ariaLabel} title={title}>
        <LogOut size={iconSize} />
        {children || "로그아웃"}
      </button>

      <AnimatePresence>
      {isModalOpen && (
        <AnimatedOverlay
          key="logout-modal"
          panelRef={trapRef}
          variant="center"
          onBackdropClick={() => setIsModalOpen(false)}
          backdropClassName="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          panelRole="dialog"
          panelAriaLabel="로그아웃"
          panelClassName="w-full max-w-sm rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--bg)] p-6 shadow-2xl"
        >
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-[var(--ink)]">로그아웃</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="닫기"
                className="grid h-10 w-10 place-items-center text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <p className="text-[var(--ink)] mb-8">
              정말로 로그아웃 하시겠습니까?
            </p>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => setIsModalOpen(false)}
                disabled={isSigningOut}
                className="rounded-xl px-5 py-2.5 text-sm font-medium text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors disabled:opacity-50"
              >
                취소
              </button>
              <button
                onClick={handleLogout}
                disabled={isSigningOut}
                className="rounded-xl bg-[var(--danger)]/10 px-6 py-2.5 text-sm font-bold text-[var(--danger-ink)] hover:bg-[var(--danger)]/20 transition-colors border-[1.5px] border-[var(--danger)]/20 disabled:opacity-50"
              >
                {isSigningOut ? "로그아웃 중..." : "로그아웃"}
              </button>
            </div>
        </AnimatedOverlay>
      )}
      </AnimatePresence>
    </>
  );
}
