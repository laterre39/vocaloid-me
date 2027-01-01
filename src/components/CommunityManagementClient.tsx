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
import {
  MAX_FEATURED_COMMUNITIES,
  sortCommunities,
} from "@/lib/communityOrder";

interface VocaCommunity {
  id: number;
  name: string;
  description: string;
  url: string;
  is_featured: boolean;
  order: number;
}

interface CommunityManagementClientProps {
  initialCommunities: VocaCommunity[];
}

function CommunityRow({
  community,
  position,
  selected,
  toggling,
  onSelect,
  onToggleFeatured,
  onEdit,
  onDelete,
}: {
  community: VocaCommunity;
  position: number | null;
  selected: boolean;
  toggling: boolean;
  onSelect: (id: number) => void;
  onToggleFeatured: (community: VocaCommunity, next: boolean) => void;
  onEdit: (community: VocaCommunity) => void;
  onDelete: (community: VocaCommunity) => void;
}) {
  return (
    <tr data-selected={selected}>
      <td>
        <input
            type="checkbox"
          checked={selected}
          onChange={() => onSelect(community.id)}
          aria-label={`${community.name} 선택`}
          className="h-6 w-6 cursor-pointer accent-miku-400"
        />
      </td>
      <td>
        <b className="font-bold">{community.name}</b>
        {community.description && (
          <span className="ml-2 text-[13px] text-[var(--muted)]">{community.description}</span>
        )}
      </td>
      <td>
        <a
          href={community.url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-[var(--accent)] hover:underline"
        >
          {community.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
        </a>
      </td>
      <td className="font-mono">{position ?? "-"}</td>
      <td>
        <AdminSwitch
          checked={community.is_featured}
          disabled={toggling}
          onChange={(next) => onToggleFeatured(community, next)}
          label={`${community.name} 메인 노출 전환`}
        />
      </td>
      <td>
        <AdminRowActions itemName={community.name} onEdit={() => onEdit(community)} onDelete={() => onDelete(community)} />
      </td>
    </tr>
  );
}

export default function CommunityManagementClient({
  initialCommunities,
}: CommunityManagementClientProps) {
  const [communities, setCommunities] = useState(initialCommunities);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentCommunity, setCurrentCommunity] = useState<VocaCommunity | null>(null);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [orderDraft, setOrderDraft] = useState<number[]>([]);
  const [confirmingOrderClose, setConfirmingOrderClose] = useState(false);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [formData, setFormData] = useState({ name: "", description: "", url: "", isFeatured: false });
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: number[]; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const prevInitialRef = useRef(initialCommunities);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (prevInitialRef.current !== initialCommunities) {
      setCommunities(initialCommunities);
      prevInitialRef.current = initialCommunities;
    }
  }, [initialCommunities]);

  const featuredCommunities = communities.filter((c) => c.is_featured);
  const featuredPositionById = new Map(
    featuredCommunities.map((community, index) => [community.id, index + 1]),
  );

  const list = useAdminList(
    communities,
    (c) =>
      `${c.name} ${c.description} ${c.url} ${c.is_featured ? "메인 노출" : "더보기"}`,
    (c, filter) => {
      if (filter === "메인 노출") return c.is_featured;
      if (filter === "더보기") return !c.is_featured;
      return true;
    },
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((community) => selectedIds.has(community.id));

  const isSomeSelected =
    list.pageRows.some((community) => selectedIds.has(community.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((community) =>
        checked ? next.add(community.id) : next.delete(community.id),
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

  const openModal = (community?: VocaCommunity) => {
    setFormError(null);
    if (community) {
      setCurrentCommunity(community);
      setFormData({
        name: community.name,
        description: community.description,
        url: community.url,
        isFeatured: community.is_featured,
      });
    } else {
      setCurrentCommunity(null);
      setFormData({ name: "", description: "", url: "", isFeatured: false });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentCommunity(null);
    setFormData({ name: "", description: "", url: "", isFeatured: false });
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (
      formData.isFeatured &&
      !currentCommunity?.is_featured &&
      featuredCommunities.length >= MAX_FEATURED_COMMUNITIES
    ) {
      setFormError(
        `메인 노출 커뮤니티는 최대 ${MAX_FEATURED_COMMUNITIES}개까지만 지정할 수 있습니다. 다른 항목의 메인 노출을 끈 후 다시 시도해 주세요.`,
      );
      return;
    }
    setLoading(true);
    setFormError(null);
    try {
      const url = currentCommunity ? `/api/communities/${currentCommunity.id}` : "/api/communities";
      const method = currentCommunity ? "PATCH" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!response.ok) {
        setFormError(await adminErrorMessage(response, "저장에 실패했습니다."));
        return;
      }
      const saved = (await response.json()) as VocaCommunity;
      setCommunities((prev) =>
        sortCommunities(
          currentCommunity
            ? prev.map((c) => (c.id === saved.id ? saved : c))
            : [...prev, saved],
        ),
      );
      closeModal();
      adminToast.success(
        `${adminToastTarget(saved.name, "커뮤니티")}을(를) ${currentCommunity ? "수정" : "등록"}했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setFormError("저장에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  /** 행 메인 노출 토글 — 수정 API로 즉시 저장, 실패 시 되돌림 */
  const handleToggleFeatured = async (
    community: VocaCommunity,
    next: boolean,
  ) => {
    if (togglingId !== null) return;
    if (next && featuredCommunities.length >= MAX_FEATURED_COMMUNITIES) {
      adminToast.error(
        `메인 노출 커뮤니티는 최대 ${MAX_FEATURED_COMMUNITIES}개까지만 지정할 수 있습니다. 다른 항목의 메인 노출을 끈 후 다시 시도해 주세요.`,
      );
      return;
    }
    setTogglingId(community.id);
    setCommunities((prev) =>
      sortCommunities(
        prev.map((c) =>
          c.id === community.id
            ? {
                ...c,
                is_featured: next,
                order: next ? featuredCommunities.length : c.order,
              }
            : c,
        ),
      ),
    );
    try {
      const response = await fetch(`/api/communities/${community.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFeatured: next }),
      });
      if (!response.ok) {
        setCommunities((prev) =>
          sortCommunities(
            prev.map((c) => (c.id === community.id ? community : c)),
          ),
        );
        adminToast.error(
          await adminErrorMessage(
            response,
            `${adminToastTarget(community.name, "커뮤니티")} 메인 노출 변경에 실패했습니다.`,
          ),
        );
        return;
      }
      const saved = (await response.json()) as VocaCommunity;
      setCommunities((prev) =>
        sortCommunities(prev.map((c) => (c.id === saved.id ? saved : c))),
      );
      adminToast.success(
        next
          ? `${adminToastTarget(community.name, "커뮤니티")}을(를) 메인 위젯에 바로 표시합니다.`
          : `${adminToastTarget(community.name, "커뮤니티")}을(를) 더보기로 바꿨습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setCommunities((prev) =>
        sortCommunities(
          prev.map((c) => (c.id === community.id ? community : c)),
        ),
      );
      adminToast.error(
        `${adminToastTarget(community.name, "커뮤니티")} 메인 노출 변경에 실패했습니다.`,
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
      const response = await fetch(`/api/communities`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setCommunities((prev) => prev.filter((c) => !removed.has(c.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !removed.has(id))));
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "커뮤니티")}을(를) 삭제했습니다. 복구 관리에서 복구할 수 있습니다.`,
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
    (id, index) => id !== featuredCommunities[index]?.id,
  );

  const openOrderModal = () => {
    setOrderDraft(featuredCommunities.map((c) => c.id));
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
      const response = await fetch("/api/communities", {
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
      setCommunities((prev) =>
        sortCommunities(
          prev.map((community) =>
            orderById.has(community.id)
              ? { ...community, order: orderById.get(community.id) as number }
              : community,
          ),
        ),
      );
      closeOrderModal();
      adminToast.success("메인 노출 커뮤니티 순서를 저장했습니다.");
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
        title="커뮤니티"
        description="메인 커뮤니티 섹션에 표시되는 링크입니다. 메인 노출로 지정한 최대 6개만 바로 보이고 나머지는 더보기 뒤에 최신순으로 표시됩니다. 등록하면 즉시 공개되며 비공개 기능은 없습니다."
        addLabel="커뮤니티 등록"
        onAdd={() => openModal()}
      >
        <button
          type="button"
          onClick={openOrderModal}
          disabled={featuredCommunities.length < 2}
          className="admin-btn"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          메인 노출 순서 조정
        </button>
      </AdminPageHead>
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="이름·설명·URL 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "메인 노출", label: "메인 노출" },
          { value: "더보기", label: "더보기" },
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
          <AdminEmpty message="등록된 커뮤니티가 없습니다" searching={list.isFiltered} />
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
                  <th>메인 순서</th>
                  <th>메인 노출</th>
                  <th className="text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                  {list.pageRows.map((community) => (
                    <CommunityRow
                      key={community.id}
                      community={community}
                      position={featuredPositionById.get(community.id) ?? null}
                      selected={selectedIds.has(community.id)}
                      toggling={togglingId === community.id}
                      onSelect={handleSelectOne}
                      onToggleFeatured={handleToggleFeatured}
                      onEdit={openModal}
                      onDelete={(c) => requestDelete([c.id], c.name)}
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
            items={list.pageRows.map((community) => ({
              key: community.id,
              title: community.name,
              itemName: community.name,
              meta: (
                <>
                  <AdminBadge tone={community.is_featured ? "mint" : "neutral"}>
                    {community.is_featured ? "메인 노출" : "더보기"}
                  </AdminBadge>
                  <span className="min-w-0 truncate">
                    {community.description ||
                      community.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </span>
                </>
              ),
              meta2: (
                <span className="min-w-0 truncate">
                  {community.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  {community.is_featured
                    ? ` · 메인 순서 ${featuredPositionById.get(community.id)}`
                    : " · 더보기 최신순"}
                </span>
              ),
              checked: selectedIds.has(community.id),
              onCheck: () => handleSelectOne(community.id),
              checkLabel: `${community.name} 선택`,
              toggle: (
                <AdminSwitch
                  checked={community.is_featured}
                  disabled={togglingId === community.id}
                  onChange={(next) => handleToggleFeatured(community, next)}
                  label={`${community.name} 메인 노출 전환`}
                />
              ),
              onEdit: () => openModal(community),
              onDelete: () => requestDelete([community.id], community.name),
              details: [
                { label: "설명", value: community.description || "-" },
                {
                  label: "링크",
                  value: (
                    <a
                      href={community.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-[var(--accent)] hover:underline"
                    >
                      {community.url
                        .replace(/^https?:\/\//, "")
                        .replace(/\/$/, "")}
                    </a>
                  ),
                },
                {
                  label: "메인 노출",
                  value: community.is_featured ? "메인 노출" : "더보기",
                },
                {
                  label: "메인 순서",
                  value: featuredPositionById.get(community.id) ?? "-",
                },
              ],
            }))}
          />
          </>
        )}
      </AdminPanel>
      <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <AdminFormModal
        open={isModalOpen}
        title={currentCommunity ? "커뮤니티 수정" : "커뮤니티 등록"}
        description="저장하면 메인 커뮤니티 섹션에 즉시 공개됩니다."
        onClose={closeModal}
      >
        <form onSubmit={handleSubmit}>
          <AdminField label="이름">
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="admin-input"
              placeholder="커뮤니티 이름"
              required
            />
          </AdminField>
          <AdminField label="설명" hint="메인에 최대 2줄까지 표시">
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="admin-input"
              rows={3}
              placeholder="커뮤니티 설명"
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
            label="메인 위젯에 바로 표시"
            hint={`최대 ${MAX_FEATURED_COMMUNITIES}개까지 지정할 수 있습니다. 끄면 더보기 뒤에 최신순으로 표시됩니다`}
            checked={formData.isFeatured}
            onChange={(next) => setFormData({ ...formData, isFeatured: next })}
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
        title="메인 노출 커뮤니티 순서 조정"
        description="메인 노출로 지정한 커뮤니티만 드래그로 순서를 바꿉니다. 더보기 항목은 최신순으로 표시되며, 저장하면 바로 반영됩니다."
        onClose={requestCloseOrderModal}
        wide
      >
        <AdminOrderList
          items={featuredCommunities.map((c) => ({
            id: c.id,
            title: c.name,
            subtitle: c.description || c.url.replace(/^https?:\/\//, ""),
            badge: "메인 노출",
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
        title="커뮤니티 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 메인 커뮤니티 섹션에서 사라지며, 복구 관리로 이동해 관리자가 복구할 수 있습니다."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
