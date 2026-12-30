"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  AdminBadge,
  AdminConfirmModal,
  AdminEmpty,
  AdminError,
  AdminField,
  AdminFormModal,
  AdminMobileList,
  AdminPageHead,
  AdminSelectAllCheckbox,
  AdminPager,
  AdminPanel,
  AdminRowActions,
  AdminSwitch,
  AdminToggleField,
  AdminToolbar,
  adminErrorMessage,
  useAdminList,
} from "@/components/admin/AdminUI";
import { adminToast, adminToastTarget } from "@/components/admin/AdminToast";
import { ImageUploadButton } from "@/components/admin/ImageUploadButton";

export interface VocaPromoPopup {
  id: number;
  title: string;
  description: string | null;
  image_url: string | null;
  link_url: string | null;
  button_label: string;
  is_active: boolean;
  display_scope: string;
  priority: number;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
}

interface FormData {
  title: string;
  description: string;
  image_url: string;
  link_url: string;
  button_label: string;
  is_active: boolean;
  display_scope: string;
  priority: string;
  starts_at: string;
  ends_at: string;
}

const EMPTY_FORM: FormData = {
  title: "",
  description: "",
  image_url: "",
  link_url: "",
  button_label: "자세히 보기",
  is_active: true,
  display_scope: "all",
  priority: "0",
  starts_at: "",
  ends_at: "",
};

/** 저장된 시각을 datetime-local 입력값(로컬 시간)으로 변환 */
function toLocalInput(value: Date | string | null): string {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatPeriod(popup: VocaPromoPopup): string {
  const fmt = (value: Date | string | null) => {
    if (!value) return null;
    const d = new Date(value);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const start = fmt(popup.starts_at);
  const end = fmt(popup.ends_at);
  if (!start && !end) return "상시";
  return `${start ?? "즉시"} ~ ${end ?? "무기한"}`;
}

function statusOf(popup: VocaPromoPopup): { label: string; tone: "mint" | "neutral" | "warn" } {
  if (!popup.is_active) return { label: "꺼짐", tone: "neutral" };
  const now = Date.now();
  if (popup.starts_at && new Date(popup.starts_at).getTime() > now) {
    return { label: "노출 전", tone: "warn" };
  }
  if (popup.ends_at && new Date(popup.ends_at).getTime() <= now) {
    return { label: "종료", tone: "neutral" };
  }
  return { label: "노출 가능", tone: "mint" };
}

export default function PromoPopupManagementClient({
  initialPopups,
}: {
  initialPopups: VocaPromoPopup[];
}) {
  const [popups, setPopups] = useState(initialPopups);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPopup, setCurrentPopup] = useState<VocaPromoPopup | null>(null);
  const [formData, setFormData] = useState<FormData>(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: number[]; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  // 노출 종료를 직접 바꾼 뒤에는 노출 시작 변경으로 덮지 않는다.
  const endsAtTouchedRef = useRef(false);
  const router = useRouter();

  useEffect(() => {
    setPopups(initialPopups);
  }, [initialPopups]);

  const list = useAdminList(
    popups,
    (p) => `${p.title} ${p.description ?? ""}`,
    (p, filter) => {
      if (filter === "노출 가능") return statusOf(p).label === "노출 가능";
      if (filter === "꺼짐") return !p.is_active;
      return true;
    },
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((popup) => selectedIds.has(popup.id));
  const isSomeSelected =
    list.pageRows.some((popup) => selectedIds.has(popup.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((popup) =>
        checked ? next.add(popup.id) : next.delete(popup.id),
      );
      return next;
    });
  };

  const handleSelectOne = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const openModal = (popup?: VocaPromoPopup) => {
    endsAtTouchedRef.current = false;
    setFormError(null);
    if (popup) {
      setCurrentPopup(popup);
      setFormData({
        title: popup.title,
        description: popup.description ?? "",
        image_url: popup.image_url ?? "",
        link_url: popup.link_url ?? "",
        button_label: popup.button_label,
        is_active: popup.is_active,
        display_scope: popup.display_scope,
        priority: String(popup.priority),
        starts_at: toLocalInput(popup.starts_at),
        ends_at: toLocalInput(popup.ends_at),
      });
    } else {
      setCurrentPopup(null);
      setFormData(EMPTY_FORM);
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    endsAtTouchedRef.current = false;
    setIsModalOpen(false);
    setCurrentPopup(null);
    setFormData(EMPTY_FORM);
    setFormError(null);
  };

  const toPayload = (form: FormData) => ({
    title: form.title,
    description: form.description,
    image_url: form.image_url,
    link_url: form.link_url,
    button_label: form.button_label,
    is_active: form.is_active,
    display_scope: form.display_scope,
    priority: Number.parseInt(form.priority, 10) || 0,
    starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : "",
    ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const url = currentPopup
        ? `/api/promo-popups/${currentPopup.id}`
        : "/api/promo-popups";
      const method = currentPopup ? "PATCH" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(formData)),
      });
      if (!response.ok) {
        setFormError(await adminErrorMessage(response, "저장에 실패했습니다."));
        return;
      }
      const saved = (await response.json()) as VocaPromoPopup;
      setPopups((prev) => {
        const next = currentPopup
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [...prev, saved];
        return next.sort((a, b) => b.priority - a.priority || b.id - a.id);
      });
      closeModal();
      adminToast.success(
        `${adminToastTarget(saved.title, "홍보 팝업")}을(를) ${currentPopup ? "수정" : "등록"}했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setFormError("저장에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  /** 행에서 바로 켜기/끄기 */
  const handleToggleActive = async (popup: VocaPromoPopup, next: boolean) => {
    setPopups((prev) =>
      prev.map((p) => (p.id === popup.id ? { ...p, is_active: next } : p)),
    );
    try {
      const response = await fetch(`/api/promo-popups/${popup.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: popup.title,
          description: popup.description ?? "",
          image_url: popup.image_url ?? "",
          link_url: popup.link_url ?? "",
          button_label: popup.button_label,
          is_active: next,
          display_scope: popup.display_scope,
          priority: popup.priority,
          starts_at: popup.starts_at
            ? new Date(popup.starts_at).toISOString()
            : "",
          ends_at: popup.ends_at ? new Date(popup.ends_at).toISOString() : "",
        }),
      });
      if (!response.ok) throw new Error("toggle failed");
      adminToast.success(
        `${adminToastTarget(popup.title, "홍보 팝업")}을(를) ${next ? "켰" : "껐"}습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setPopups((prev) =>
        prev.map((p) =>
          p.id === popup.id ? { ...p, is_active: popup.is_active } : p,
        ),
      );
      adminToast.error(
        `${adminToastTarget(popup.title, "홍보 팝업")} 노출 변경에 실패했습니다. 네트워크 상태를 확인해 주세요.`,
      );
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/promo-popups", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setPopups((prev) => prev.filter((p) => !removed.has(p.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !removed.has(id))));
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "홍보 팝업")}을(를) 삭제했습니다. 복구 관리에서 복구할 수 있습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setDeleteError("삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <AdminPageHead
        title="홍보 팝업"
        description="사이트 자체 홍보·공지 팝업입니다. 켜져 있고 기간 안에 있어도 우선순위가 가장 높은 하나만 방문당 한 번 표시되며, 이미 본 방문자에게는 다시 뜨지 않습니다. 생일 팝업과는 별개로 각각 표시되고, 오늘 하루 그만보기를 누르면 그날은 홍보 팝업이 다시 뜨지 않습니다."
        addLabel="팝업 등록"
        onAdd={() => openModal()}
      />
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="제목·설명 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "노출 가능", label: "노출 가능" },
          { value: "꺼짐", label: "꺼짐" },
        ]}
        filter={list.filter}
        onFilterChange={list.setFilter}
        total={list.filtered.length}
        selectedCount={selectedIds.size}
        onDeleteSelected={() => {
          setDeleteError(null);
          setDeleteTarget({
            ids: [...selectedIds],
            name: `선택한 ${selectedIds.size}개 항목`,
          });
        }}
      />

      <AdminPanel>
        {list.pageRows.length === 0 ? (
          <AdminEmpty message="등록된 홍보 팝업이 없습니다" searching={list.isFiltered} />
        ) : (
          <>
          <table className="admin-table min-w-[880px] table-fixed">
            {/* 셀 좌우 패딩(px-4=32px) 포함 너비. 토글 44px·관리 버튼 2개가
                패딩을 뺀 칸보다 넓으면 옆 칸과 겹치므로 넉넉히 잡는다. */}
            <colgroup>
              <col className="w-[52px]" />
              <col />
              <col className="w-[92px]" />
              <col className="w-[100px]" />
              <col className="w-[140px]" />
              <col className="w-[80px]" />
              <col className="w-[80px]" />
              <col className="w-[144px]" />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <AdminSelectAllCheckbox
                    checked={isAllSelected}
                    indeterminate={isSomeSelected}
                    onChange={handleSelectAll}
                    ariaLabel="현재 페이지 전체 선택"
                    className="h-6 w-6 cursor-pointer accent-miku-400"
                  />
                </th>
                <th>제목</th>
                <th>상태</th>
                <th>노출 페이지</th>
                <th>노출 기간</th>
                <th>우선순위</th>
                <th>켜기</th>
                <th className="text-right">관리</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((popup) => {
                const status = statusOf(popup);
                return (
                  <tr key={popup.id} data-selected={selectedIds.has(popup.id)}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(popup.id)}
                        onChange={() => handleSelectOne(popup.id)}
                        aria-label={`${popup.title} 선택`}
                        className="h-6 w-6 cursor-pointer accent-miku-400"
                      />
                    </td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        {popup.image_url && (
                          // 어드민 썸네일 미리보기 (임의 https 이미지)
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={popup.image_url}
                            alt=""
                            className="h-12 w-[72px] flex-none rounded-[8px] border border-[var(--line)] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <b className="block truncate font-bold">{popup.title}</b>
                          {popup.description && (
                            <span className="block truncate text-xs text-[var(--muted)]">
                              {popup.description}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
                    </td>
                    <td className="whitespace-nowrap">{popup.display_scope === "home" ? "메인만" : "전체 페이지"}</td>
                    <td className="text-[13px] leading-snug">{formatPeriod(popup)}</td>
                    <td className="font-mono">{popup.priority}</td>
                    <td>
                      <AdminSwitch
                        checked={popup.is_active}
                        onChange={(next) => handleToggleActive(popup, next)}
                        label={`${popup.title} 켜기/끄기`}
                      />
                    </td>
                    <td>
                      <AdminRowActions
                        itemName={popup.title}
                        onEdit={() => openModal(popup)}
                        onDelete={() => {
                          setDeleteError(null);
                          setDeleteTarget({ ids: [popup.id], name: popup.title });
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <AdminMobileList
            selectAll={{
              checked: isAllSelected,
              indeterminate: isSomeSelected,
              onChange: handleSelectAll,
              label: "현재 페이지 전체 선택",
            }}
            items={list.pageRows.map((popup) => {
              const status = statusOf(popup);
              const scope = popup.display_scope === "home" ? "메인만" : "전체 페이지";
              return {
                key: popup.id,
                media: popup.image_url ? (
                  // 어드민 썸네일 미리보기 (임의 https 이미지)
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={popup.image_url}
                    alt=""
                    className="h-12 w-[72px] flex-none rounded-[8px] border border-[var(--line)] object-cover"
                  />
                ) : undefined,
                title: popup.title,
                itemName: popup.title,
                meta: (
                  <>
                    <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
                    <span>
                      {scope} · {formatPeriod(popup)}
                    </span>
                  </>
                ),
                meta2: (
                  <span className="min-w-0 truncate">
                    우선순위 {popup.priority}
                    {popup.button_label
                      ? ` · 버튼: ${popup.button_label}`
                      : ""}
                    {popup.description ? ` · ${popup.description}` : ""}
                  </span>
                ),
                checked: selectedIds.has(popup.id),
                onCheck: () => handleSelectOne(popup.id),
                checkLabel: `${popup.title} 선택`,
                toggle: (
                  <AdminSwitch
                    checked={popup.is_active}
                    onChange={(next) => handleToggleActive(popup, next)}
                    label={`${popup.title} 켜기/끄기`}
                  />
                ),
                onEdit: () => openModal(popup),
                editLabel: "수정",
                onDelete: () => {
                  setDeleteError(null);
                  setDeleteTarget({ ids: [popup.id], name: popup.title });
                },
                deleteLabel: "삭제",
                details: [
                  { label: "설명", value: popup.description || "-" },
                  { label: "상태", value: status.label },
                  { label: "노출 페이지", value: scope },
                  { label: "노출 기간", value: formatPeriod(popup) },
                  { label: "우선순위", value: popup.priority },
                  { label: "버튼 문구", value: popup.button_label || "-" },
                  {
                    label: "링크",
                    value: popup.link_url ? (
                      <a
                        href={popup.link_url}
                        target={popup.link_url.startsWith("http") ? "_blank" : undefined}
                        rel={popup.link_url.startsWith("http") ? "noopener noreferrer" : undefined}
                        className="break-all text-[var(--accent)] underline"
                      >
                        {popup.link_url}
                      </a>
                    ) : (
                      "-"
                    ),
                  },
                  {
                    label: "이미지 URL",
                    value: popup.image_url ? (
                      <span className="break-all">{popup.image_url}</span>
                    ) : (
                      "-"
                    ),
                  },
                ],
              };
            })}
          />
          </>
        )}
      </AdminPanel>
      <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <AdminFormModal
        open={isModalOpen}
        title={currentPopup ? "홍보 팝업 수정" : "홍보 팝업 등록"}
        onClose={closeModal}
        wide
      >
        <form onSubmit={handleSubmit}>
          <AdminField label="제목">
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="admin-input"
              placeholder="팝업 제목"
              required
            />
          </AdminField>
          <AdminField label="설명" hint="(선택)">
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="admin-input"
              placeholder="팝업 설명"
              rows={3}
            />
          </AdminField>
          <AdminField label="이미지 URL" hint="(선택) https 주소 또는 파일 업로드">
            <div className="flex gap-2">
              <input
                type="url"
                value={formData.image_url}
                onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                className="admin-input min-w-0 flex-1"
                placeholder="https://..."
              />
              <ImageUploadButton
                purpose="promo-popup"
                successMessage="팝업 이미지를 업로드했습니다."
                onUploaded={(url) =>
                  setFormData((prev) => ({ ...prev, image_url: url }))
                }
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
              권장 비율은 4:3~16:9 가로형(예: 1200×900)입니다. 그 외 비율도
              잘리지 않고 원본 비율 그대로 축소되어 표시됩니다.
            </p>
          </AdminField>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <AdminField label="링크 URL" hint="(선택) 내부 경로 또는 https · 비우면 버튼이 닫기 역할">
              <input
                type="text"
                value={formData.link_url}
                onChange={(e) => setFormData({ ...formData, link_url: e.target.value })}
                className="admin-input"
                placeholder="/event 또는 https://..."
              />
            </AdminField>
            <AdminField label="버튼 문구" hint="비우면 자세히 보기">
              <input
                type="text"
                value={formData.button_label}
                onChange={(e) => setFormData({ ...formData, button_label: e.target.value })}
                className="admin-input"
                placeholder="자세히 보기"
              />
            </AdminField>
            <AdminField label="노출 페이지" hint="전체 페이지여도 어드민·로그인 페이지는 제외">
              <select
                value={formData.display_scope}
                onChange={(e) => setFormData({ ...formData, display_scope: e.target.value })}
                className="admin-input"
              >
                <option value="all">전체 페이지 (어드민·로그인 제외)</option>
                <option value="home">메인만</option>
              </select>
            </AdminField>
            <AdminField label="우선순위" hint="높을수록 먼저 · 하나만 표시 · 동률이면 최근 등록 우선">
              <input
                type="number"
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="admin-input"
              />
            </AdminField>
          </div>
          {/* 일시 입력은 고유 최소 너비가 커서 두 칸 배치 시 겹친다.
            모달 너비 안에서는 한 줄씩 쌓는다. */}
          <AdminField label="노출 시작" hint="(선택) 비우면 즉시">
            <input
              type="datetime-local"
              value={formData.starts_at}
              onChange={(e) => {
                const startsAt = e.target.value;
                setFormData((prev) => ({
                  ...prev,
                  starts_at: startsAt,
                  // 노출 종료가 비어 있거나 시작보다 빠르면 같은 시각으로 맞춘다.
                  // 노출 종료를 직접 바꾼 뒤에는 덮지 않는다.
                  ends_at:
                    startsAt &&
                    !endsAtTouchedRef.current &&
                    (!prev.ends_at || prev.ends_at < startsAt)
                      ? startsAt
                      : prev.ends_at,
                }));
              }}
              className="admin-input"
            />
          </AdminField>
          <AdminField label="노출 종료" hint="(선택) 비우면 무기한 · 시작 지정 시 자동 입력">
            <input
              type="datetime-local"
              value={formData.ends_at}
              min={formData.starts_at || undefined}
              onChange={(e) => {
                endsAtTouchedRef.current = true;
                setFormData({ ...formData, ends_at: e.target.value });
              }}
              className="admin-input"
            />
          </AdminField>
          <AdminToggleField
            label="팝업 켜기"
            hint="끄면 기간 안이어도 표시되지 않습니다"
            checked={formData.is_active}
            onChange={(next) => setFormData({ ...formData, is_active: next })}
          />
          <AdminError error={formError} />
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={closeModal} className="admin-btn">
              취소
            </button>
            <button type="submit" disabled={loading} className="admin-btn admin-btn-primary">
              {loading ? "저장 중..." : "저장"}
            </button>
          </div>
        </form>
      </AdminFormModal>

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="홍보 팝업 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 홍보 팝업 목록에서 사라지며, 복구 관리로 이동해 관리자가 복구할 수 있습니다."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
