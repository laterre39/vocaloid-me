"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Save } from "lucide-react";
import { AdminOrderList } from "@/components/admin/AdminOrderMode";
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
import { sortSites } from "@/lib/siteOrder";

interface VocaSite {
  id: number;
  name: string;
  url: string;
  show: boolean;
  order: number;
}

interface SiteManagementClientProps {
  initialSites: VocaSite[];
}

function SiteRow({
  site,
  position,
  selected,
  toggling,
  onSelect,
  onToggleShow,
  onEdit,
  onDelete,
}: {
  site: VocaSite;
  position: number | null;
  selected: boolean;
  toggling: boolean;
  onSelect: (id: number) => void;
  onToggleShow: (site: VocaSite, next: boolean) => void;
  onEdit: (site: VocaSite) => void;
  onDelete: (site: VocaSite) => void;
}) {
  return (
    <tr data-selected={selected}>
      <td>
        <input
            type="checkbox"
          checked={selected}
          onChange={() => onSelect(site.id)}
          aria-label={`${site.name} 선택`}
          className="h-6 w-6 cursor-pointer accent-miku-400"
        />
      </td>
      <td>
        <b className="font-bold">{site.name}</b>
      </td>
      <td>
        <a
          href={site.url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-[var(--accent)] hover:underline"
        >
          {site.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
        </a>
      </td>
      <td className="font-mono">{position ?? "-"}</td>
      <td>
        <AdminSwitch
          checked={site.show}
          disabled={toggling}
          onChange={(next) => onToggleShow(site, next)}
          label={`${site.name} 푸터 노출 전환`}
        />
      </td>
      <td>
        <AdminRowActions itemName={site.name} onEdit={() => onEdit(site)} onDelete={() => onDelete(site)} />
      </td>
    </tr>
  );
}

export default function SiteManagementClient({ initialSites }: SiteManagementClientProps) {
  const [sites, setSites] = useState(() => sortSites(initialSites));
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentSite, setCurrentSite] = useState<VocaSite | null>(null);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [orderDraft, setOrderDraft] = useState<number[]>([]);
  const [confirmingOrderClose, setConfirmingOrderClose] = useState(false);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [formData, setFormData] = useState({ name: "", url: "", show: true });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: number[]; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const prevInitialRef = useRef(initialSites);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (prevInitialRef.current !== initialSites) {
      setSites(sortSites(initialSites));
      prevInitialRef.current = initialSites;
    }
  }, [initialSites]);

  const footerSites = sites.filter((s) => s.show);
  const footerPositionById = new Map(
    footerSites.map((site, index) => [site.id, index + 1]),
  );

  const list = useAdminList(
    sites,
    (s) => `${s.name} ${s.url} ${s.show ? "푸터 노출" : "전체 보기만"}`,
    (s, filter) => {
      if (filter === "푸터 노출") return s.show;
      return true;
    },
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((site) => selectedIds.has(site.id));

  const isSomeSelected =
    list.pageRows.some((site) => selectedIds.has(site.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((site) =>
        checked ? next.add(site.id) : next.delete(site.id),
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

  const openModal = (site?: VocaSite) => {
    setFormError(null);
    if (site) {
      setCurrentSite(site);
      setFormData({ name: site.name, url: site.url, show: site.show });
    } else {
      setCurrentSite(null);
      setFormData({ name: "", url: "", show: true });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentSite(null);
    setFormData({ name: "", url: "", show: true });
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const url = currentSite ? `/api/sites/${currentSite.id}` : "/api/sites";
      const method = currentSite ? "PATCH" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!response.ok) {
        setFormError(await adminErrorMessage(response, "저장에 실패했습니다."));
        return;
      }
      const saved = (await response.json()) as VocaSite;
      setSites((prev) =>
        sortSites(
          currentSite ? prev.map((s) => (s.id === saved.id ? saved : s)) : [...prev, saved],
        ),
      );
      closeModal();
      adminToast.success(
        `${adminToastTarget(saved.name, "사이트")}을(를) ${currentSite ? "수정" : "등록"}했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setFormError("저장에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  /** 행 공개 토글 — 기존 수정 API로 즉시 저장, 실패 시 되돌림 */
  const handleToggleShow = async (site: VocaSite, next: boolean) => {
    if (togglingId !== null) return;
    setTogglingId(site.id);
    const restSites = sites.filter((s) => !s.show && s.id !== site.id);
    const optimisticOrder = next
      ? footerSites.length
      : Math.max(-1, ...restSites.map((s) => s.order)) + 1;
    setSites((prev) =>
      sortSites(
        prev.map((s) =>
          s.id === site.id ? { ...s, show: next, order: optimisticOrder } : s,
        ),
      ),
    );
    try {
      const response = await fetch(`/api/sites/${site.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: site.name, url: site.url, show: next }),
      });
      if (!response.ok) {
        setSites((prev) => sortSites(prev.map((s) => (s.id === site.id ? site : s))));
        adminToast.error(
          `${adminToastTarget(site.name, "사이트")} 푸터 노출 저장에 실패했습니다.`,
        );
        return;
      }
      const saved = (await response.json()) as VocaSite;
      setSites((prev) =>
        sortSites(prev.map((s) => (s.id === saved.id ? saved : s))),
      );
      adminToast.success(
        next
          ? `${adminToastTarget(site.name, "사이트")}을(를) 푸터에 노출합니다.`
          : `${adminToastTarget(site.name, "사이트")}을(를) 전체 보기만으로 바꿨습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setSites((prev) => sortSites(prev.map((s) => (s.id === site.id ? site : s))));
      adminToast.error(
        `${adminToastTarget(site.name, "사이트")} 푸터 노출 저장에 실패했습니다.`,
      );
    } finally {
      setTogglingId(null);
    }
  };

  const requestDelete = (ids: number[], name: string) => {
    setDeleteError(null);
    setDeleteTarget({ ids, name });
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/sites`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setSites((prev) => prev.filter((s) => !removed.has(s.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !removed.has(id))));
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "사이트")}을(를) 삭제했습니다. 복구 관리에서 복구할 수 있습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setDeleteError("삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  const hasOrderChanges = orderDraft.some(
    (id, index) => id !== footerSites[index]?.id,
  );

  const openOrderModal = () => {
    setOrderDraft(footerSites.map((site) => site.id));
    setOrderError(null);
    setConfirmingOrderClose(false);
    setIsOrderModalOpen(true);
  };

  const closeOrderModal = () => {
    setConfirmingOrderClose(false);
    setOrderError(null);
    setIsOrderModalOpen(false);
  };

  const requestCloseOrderModal = () => {
    if (orderSaving) return;
    if (hasOrderChanges) {
      setConfirmingOrderClose(true);
    } else {
      closeOrderModal();
    }
  };

  const handleSaveOrder = async () => {
    if (orderSaving || !hasOrderChanges) return;
    const orderedIds = orderDraft;
    setOrderSaving(true);
    setOrderError(null);
    try {
      const response = await fetch("/api/sites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: orderedIds.map((id, index) => ({ id, order: index })),
        }),
      });
      if (!response.ok) {
        setOrderError(await adminErrorMessage(response, "순서 저장에 실패했습니다."));
        return;
      }
      const orderById = new Map(orderedIds.map((id, index) => [id, index]));
      setSites((prev) =>
        sortSites(
          prev.map((site) =>
            orderById.has(site.id)
              ? { ...site, order: orderById.get(site.id) as number }
              : site,
          ),
        ),
      );
      closeOrderModal();
      adminToast.success("푸터 노출 사이트 순서를 저장했습니다.");
      router.refresh();
    } catch (error) {
      console.error(error);
      setOrderError("순서 저장에 실패했습니다.");
    } finally {
      setOrderSaving(false);
    }
  };

  if (!mounted) {
    return null;
  }

  return (
    <div>
      <AdminPageHead
        title="사이트"
        description="푸터 노출로 지정한 링크만 푸터에 바로 표시되고 나머지는 전체 보기 모달에만 표시됩니다. 순서 조정은 푸터 노출 항목만 대상으로 합니다."
        addLabel="사이트 등록"
        onAdd={() => openModal()}
      >
        <button
          type="button"
          onClick={openOrderModal}
          disabled={footerSites.length < 2}
          className="admin-btn"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          푸터 노출 순서 조정
        </button>
      </AdminPageHead>
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="이름·URL 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "푸터 노출", label: "푸터 노출" },
        ]}
        filter={list.filter}
        onFilterChange={list.setFilter}
        total={list.filtered.length}
        selectedCount={selectedIds.size}
        onDeleteSelected={() =>
          requestDelete([...selectedIds], `선택한 ${selectedIds.size}개 항목`)
        }
      />

      <AdminPanel>
        {list.pageRows.length === 0 ? (
          <AdminEmpty message="등록된 사이트가 없습니다" searching={list.isFiltered} />
        ) : (
          <>
          <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-12">
                    <AdminSelectAllCheckbox
                      checked={isAllSelected}
                      indeterminate={isSomeSelected}
                      onChange={handleSelectAll}
                      ariaLabel="현재 페이지 전체 선택"
                      className="h-6 w-6 cursor-pointer accent-miku-400"
                    />
                  </th>
                  <th>이름</th>
                  <th>링크</th>
                  <th>푸터 순서</th>
                  <th>푸터 노출</th>
                  <th className="text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                  {list.pageRows.map((site) => (
                    <SiteRow
                      key={site.id}
                      site={site}
                      position={footerPositionById.get(site.id) ?? null}
                      selected={selectedIds.has(site.id)}
                      toggling={togglingId === site.id}
                      onSelect={handleSelectOne}
                      onToggleShow={handleToggleShow}
                      onEdit={openModal}
                      onDelete={(s) => requestDelete([s.id], s.name)}
                    />
                  ))}
              </tbody>
          </table>
          <AdminMobileList
            selectAll={{
              checked: isAllSelected,
              indeterminate: isSomeSelected,
              onChange: handleSelectAll,
              label: "현재 페이지 전체 선택",
            }}
            items={list.pageRows.map((site) => ({
              key: site.id,
              title: site.name,
              itemName: site.name,
              meta: (
                <>
                  <AdminBadge tone={site.show ? "mint" : "neutral"}>
                    {site.show ? "푸터 노출" : "전체 보기만"}
                  </AdminBadge>
                  <span className="min-w-0 truncate">
                    {site.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </span>
                </>
              ),
              meta2: (
                <span>
                  {site.show
                    ? `푸터 순서 ${footerPositionById.get(site.id)}`
                    : "전체 보기만"}
                </span>
              ),
              checked: selectedIds.has(site.id),
              onCheck: () => handleSelectOne(site.id),
              checkLabel: `${site.name} 선택`,
              toggle: (
                <AdminSwitch
                  checked={site.show}
                  disabled={togglingId === site.id}
                  onChange={(next) => handleToggleShow(site, next)}
                  label={`${site.name} 푸터 노출 전환`}
                />
              ),
              onEdit: () => openModal(site),
              onDelete: () => requestDelete([site.id], site.name),
              details: [
                {
                  label: "링크",
                  value: (
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-[var(--accent)] hover:underline"
                    >
                      {site.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  ),
                },
                {
                  label: "푸터 순서",
                  value: footerPositionById.get(site.id) ?? "-",
                },
                { label: "푸터 노출", value: site.show ? "푸터 노출" : "전체 보기만" },
              ],
            }))}
          />
          </>
        )}
      </AdminPanel>
      <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <AdminFormModal
        open={isModalOpen}
        title={currentSite ? "사이트 수정" : "사이트 등록"}
        onClose={closeModal}
      >
        <form onSubmit={handleSubmit}>
          <AdminField label="이름">
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="admin-input"
              placeholder="사이트 이름"
              required
            />
          </AdminField>
          <AdminField label="URL" hint="https://를 포함한 전체 주소">
            <input
              type="url"
              value={formData.url}
              onChange={(e) => setFormData({ ...formData, url: e.target.value })}
              className="admin-input"
              placeholder="https://example.com"
              required
            />
          </AdminField>
          <AdminToggleField
            label="푸터 노출"
            hint="켜면 푸터 노출 순서 맨 뒤에 붙고, 끄면 전체 보기 모달에만 표시됩니다"
            checked={formData.show}
            onChange={(next) => setFormData({ ...formData, show: next })}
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

      <AdminFormModal
        open={isOrderModalOpen}
        title="푸터 노출 사이트 순서 조정"
        description="푸터 노출로 지정한 사이트만 드래그로 순서를 바꿉니다. 전체 보기만 항목은 포함되지 않으며, 저장하면 푸터 사이트 위젯에 바로 반영됩니다."
        onClose={requestCloseOrderModal}
        wide
      >
        <AdminOrderList
          items={footerSites.map((site) => ({
            id: site.id,
            title: site.name,
            subtitle: site.url.replace(/^https?:\/\//, ""),
            badge: "푸터 노출",
          }))}
          orderedIds={orderDraft}
          onChange={setOrderDraft}
        />
        <AdminError error={orderError} />
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={requestCloseOrderModal}
            disabled={orderSaving}
            className="admin-btn"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSaveOrder}
            disabled={orderSaving || !hasOrderChanges}
            className="admin-btn admin-btn-primary"
          >
            <Save className="h-4 w-4" aria-hidden />
            {orderSaving ? "저장 중..." : "순서 저장"}
          </button>
        </div>
      </AdminFormModal>

      <AdminConfirmModal
        open={confirmingOrderClose}
        title="변경한 순서를 버리시겠습니까?"
        description="저장하지 않은 순서 변경이 사라지고 원래 순서로 돌아갑니다."
        confirmLabel="버리고 나가기"
        loadingLabel="나가는 중..."
        confirmTone="primary"
        onCancel={() => setConfirmingOrderClose(false)}
        onConfirm={closeOrderModal}
      />

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="사이트 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 푸터와 전체 보기 모달에서 사라지며, 복구 관리로 이동해 관리자가 복구할 수 있습니다."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
