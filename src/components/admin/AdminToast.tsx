"use client";

/**
 * 어드민 토스트 알림.
 * 등록·수정·삭제·토글 등 작업이 성사됐는지 하단에 짧게 알려준다.
 * 호출은 adminToast.success/error로 어디서든 하고, 표시는 AdminShell에
 * 마운트된 AdminToastViewport가 이벤트를 받아 담당한다.
 * 모달 안에 인라인 오류가 뜨는 실패(폼 저장·삭제 확인)는 중복을 피하려고
 * 토스트를 띄우지 않고, 인라인 표시가 없는 실패만 토스트로 알린다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, X, XCircle } from "lucide-react";
import { EASE_OUT } from "@/components/motion";

type ToastTone = "success" | "error";

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

const TOAST_EVENT = "admin-toast";
const SUCCESS_MS = 3200;
const ERROR_MS = 5000;
const MAX_TOASTS = 3;

function emit(tone: ToastTone, message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ tone: ToastTone; message: string }>(TOAST_EVENT, {
      detail: { tone, message },
    }),
  );
}

/**
 * 토스트에 대상 제목을 넣을 때 쓰는 표기. 긴 제목은 잘라 토스트가
 * 화면을 덮지 않게 하고, 제목을 모르면 대체 표기를 그대로 쓴다.
 */
export function adminToastTarget(
  name: string | null | undefined,
  fallback: string,
): string {
  const trimmed = name?.trim();
  if (!trimmed) return fallback;
  // 일괄 작업의 "선택한 N개 항목"은 제목이 아니므로 따옴표 없이 쓴다.
  if (trimmed.startsWith("선택한 ")) return trimmed;
  const short = trimmed.length > 40 ? `${trimmed.slice(0, 40)}…` : trimmed;
  return `‘${short}’`;
}

export const adminToast = {
  success: (message: string) => emit("success", message),
  error: (message: string) => emit("error", message),
};

export function AdminToastViewport() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    const onToast = (event: Event) => {
      const { tone, message } = (
        event as CustomEvent<{ tone: ToastTone; message: string }>
      ).detail;
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), { id, tone, message }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), tone === "error" ? ERROR_MS : SUCCESS_MS),
      );
    };
    window.addEventListener(TOAST_EVENT, onToast);
    const pending = timers.current;
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, [dismiss]);

  if (!mounted) return null;

  // body 포털로 렌더한다. AdminShell 안에 두면 모달 포커스 트랩이 배경에
  // 거는 inert에 함께 걸려 토스트 닫기 버튼·라이브 영역이 죽는다.
  // (트랩 쪽에서도 이 뷰포트는 inert 대상에서 제외한다.)
  return createPortal(
    <div
      data-admin-toast-viewport
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            role={toast.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex w-full max-w-[440px] items-center gap-2.5 rounded-[12px] border-[1.5px] px-4 py-3 text-sm font-semibold shadow-xl ${
              toast.tone === "error"
                ? "border-[var(--danger)]/50 bg-[var(--card)] text-[var(--danger-ink)]"
                : "border-miku-400/60 bg-[var(--card)] text-[var(--ink)]"
            }`}
          >
            {toast.tone === "error" ? (
              <XCircle className="h-5 w-5 flex-none text-[var(--danger)]" aria-hidden />
            ) : (
              <CheckCircle2 className="h-5 w-5 flex-none text-[var(--accent)]" aria-hidden />
            )}
            <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="알림 닫기"
              className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--hover-surface)] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
