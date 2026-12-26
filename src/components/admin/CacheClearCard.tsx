"use client";

/**
 * 전체 캐시 비우기 비상 버튼 (관리자 전용, 대시보드).
 * 평소에는 기능별 캐시 무효화가 동작하므로, 캐시가 꼬였을 때만 쓴다.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { AdminConfirmModal, adminErrorMessage } from "@/components/admin/AdminUI";
import { adminToast } from "@/components/admin/AdminToast";

export default function CacheClearCard() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/cache/clear", { method: "POST" });
      if (!response.ok) {
        setError(await adminErrorMessage(response, "캐시 비우기에 실패했습니다."));
        return;
      }
      setOpen(false);
      adminToast.success("전체 캐시를 비웠습니다.");
      router.refresh();
    } catch (err) {
      console.error(err);
      setError("캐시 비우기에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] px-5 py-4">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-sm font-bold tracking-[-0.02em] text-[var(--ink)]">
          <span className="h-[7px] w-[7px] flex-none rounded-full bg-miku-400" aria-hidden />
          캐시 관리
        </h2>
        <p className="ml-[15px] mt-0.5 text-[13px] leading-relaxed text-[var(--muted)]">
          평소에는 기능별로 캐시가 자동 갱신됩니다. 표시가 꼬였을 때만 전체를
          비우세요.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="admin-btn flex-none"
      >
        <RefreshCw className="h-4 w-4" aria-hidden />
        전체 캐시 비우기
      </button>

      <AdminConfirmModal
        open={open}
        title="전체 캐시 비우기"
        description="사이트의 모든 데이터 캐시를 비웁니다. 비운 뒤 첫 조회는 VocaDB·YouTube 등 외부 API에 한꺼번에 몰릴 수 있어 페이지가 잠시 느려질 수 있습니다. 계속하시겠습니까?"
        loading={loading}
        error={error}
        confirmLabel="비우기"
        loadingLabel="비우는 중..."
        confirmTone="primary"
        onCancel={() => setOpen(false)}
        onConfirm={handleConfirm}
      />
    </section>
  );
}
