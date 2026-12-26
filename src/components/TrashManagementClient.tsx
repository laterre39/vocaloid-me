"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2 } from "lucide-react";
import {
  ADMIN_PAGE_SIZE,
  AdminBadge,
  AdminConfirmModal,
  AdminEmpty,
  AdminMobileList,
  AdminPageHead,
  AdminPager,
  AdminPanel,
  AdminSelectAllCheckbox,
  adminErrorMessage,
} from "@/components/admin/AdminUI";
import { adminToast, adminToastTarget } from "@/components/admin/AdminToast";
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from "@/hooks/useUrlListState";

import type { SoftDeleteResource, TrashItem } from "@/lib/softDelete";
import {
  RESOURCE_LABELS,
  formatAdminDateTime,
} from "@/components/admin/trashAuditShared";

const RESOURCE_ORDER = Object.keys(RESOURCE_LABELS) as SoftDeleteResource[];

function itemKey(item: TrashItem): string {
  return `${item.resource}:${item.id}`;
}

interface TrashManagementClientProps {
  initialItems: TrashItem[];
  /** 삭제 일시 컬럼 마이그레이션이 아직 적용되지 않아 복구 관리를 쓸 수 없는 상태 */
  unavailable: boolean;
  /** 영구 삭제 가능 여부 (ADMIN 전용). 에디터에게는 버튼을 숨긴다. */
  canPurge: boolean;
}

export default function TrashManagementClient({
  initialItems,
  unavailable,
  canPurge,
}: TrashManagementClientProps) {
  const router = useRouter();
  const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
  const [items, setItems] = useState(initialItems);
  const [filter, setFilter] = useState<"전체" | SoftDeleteResource>(() => {
    const value = initialParams.get("filter");
    return value && RESOURCE_ORDER.includes(value as SoftDeleteResource)
      ? (value as SoftDeleteResource)
      : "전체";
  });
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [trashPage, setTrashPage] = useState(() =>
    parsePageParam(initialParams.get("page")),
  );
  useUrlChangeEffect(onUrlChange, (params) => {
    const value = params.get("filter");
    setFilter(
      value && RESOURCE_ORDER.includes(value as SoftDeleteResource)
        ? (value as SoftDeleteResource)
        : "전체",
    );
    setTrashPage(parsePageParam(params.get("page")));
    setSelectedKeys(new Set());
  });
  const [busy, setBusy] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<{
    items: TrashItem[];
    name: string;
  } | null>(null);
  const [purgeError, setPurgeError] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<{
    items: TrashItem[];
    name: string;
  } | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  // router.refresh()로 새 서버 데이터가 오면 로컬 목록을 맞춘다.
  const prevInitialRef = useRef(initialItems);
  useEffect(() => {
    if (prevInitialRef.current !== initialItems) {
      setItems(initialItems);
    }
    prevInitialRef.current = initialItems;
  }, [initialItems]);

  const resourceCounts = useMemo(() => {
    const counts = new Map<SoftDeleteResource, number>();
    for (const item of items) {
      counts.set(item.resource, (counts.get(item.resource) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(
    () =>
      filter === "전체"
        ? items
        : items.filter((item) => item.resource === filter),
    [items, filter],
  );

  const trashTotalPages = Math.max(
    1,
    Math.ceil(filteredItems.length / ADMIN_PAGE_SIZE),
  );
  const safeTrashPage = Math.min(trashPage, trashTotalPages);
  const trashPageRows = filteredItems.slice(
    (safeTrashPage - 1) * ADMIN_PAGE_SIZE,
    safeTrashPage * ADMIN_PAGE_SIZE,
  );

  const selectedItems = useMemo(
    () => items.filter((item) => selectedKeys.has(itemKey(item))),
    [items, selectedKeys],
  );
  // 에디터는 자기가 삭제한 항목만 선택·복구할 수 있다 (ADMIN은 전부).
  const selectableRows = trashPageRows.filter(
    (item) => canPurge || item.canRestore,
  );
  const isAllSelected =
    selectableRows.length > 0 &&
    selectableRows.every((item) => selectedKeys.has(itemKey(item)));
  const isSomeSelected =
    selectableRows.some((item) => selectedKeys.has(itemKey(item))) &&
    !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      selectableRows.forEach((item) =>
        checked ? next.add(itemKey(item)) : next.delete(itemKey(item)),
      );
      return next;
    });
  };

  // 선택·복구할 수 없는 항목을 누르면 이유를 토스트로 알린다.
  const notifyCannotRestore = (item: TrashItem) => {
    adminToast.error(
      item.deletedBy
        ? "본인이 삭제한 항목만 복구할 수 있습니다."
        : "삭제한 사람을 알 수 없어 관리자만 복구할 수 있습니다.",
    );
  };

  const handleSelectOne = (item: TrashItem) => {
    const key = itemKey(item);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const changeFilter = (next: "전체" | SoftDeleteResource) => {
    setFilter(next);
    setTrashPage(1);
    updateParams({ filter: next === "전체" ? null : next, page: null });
    // 보이지 않는 항목이 선택된 채 복구·영구 삭제되지 않게 비운다.
    setSelectedKeys(new Set());
  };

  /**
   * 복구·영구 삭제 실행. 선택 항목이 여러 종류에 걸쳐 있으면 종류별로 나눠 호출하고,
   * 성공한 항목만 목록·선택에서 제거한다. 실패하면 그 지점에서 멈추고 오류를 보여준다.
   */
  const runAction = async (
    action: "restore" | "purge",
    targets: TrashItem[],
  ): Promise<boolean> => {
    if (busy || targets.length === 0) return false;
    setBusy(true);
    const byResource = new Map<SoftDeleteResource, TrashItem[]>();
    for (const item of targets) {
      const group = byResource.get(item.resource) ?? [];
      group.push(item);
      byResource.set(item.resource, group);
    }
    const succeededKeys = new Set<string>();
    let failure: string | null = null;
    try {
      for (const [resource, group] of byResource) {
        const response = await fetch("/api/trash", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            resource,
            ids: group.map((item) => item.id),
          }),
        });
        if (!response.ok) {
          failure = await adminErrorMessage(
            response,
            action === "restore"
              ? "복구에 실패했습니다."
              : "영구 삭제에 실패했습니다.",
          );
          break;
        }
        for (const item of group) succeededKeys.add(itemKey(item));
      }
    } catch (error) {
      console.error(error);
      failure =
        action === "restore"
          ? "복구에 실패했습니다."
          : "영구 삭제에 실패했습니다.";
    } finally {
      setBusy(false);
    }

    if (succeededKeys.size > 0) {
      setItems((prev) => prev.filter((item) => !succeededKeys.has(itemKey(item))));
      setSelectedKeys((prev) =>
        new Set([...prev].filter((key) => !succeededKeys.has(key))),
      );
      // 부분 성공 시 성공 항목을 모달 대상에서 빼야 재시도가 남은 항목만 보낸다.
      const pruneTarget = (
        prev: { items: TrashItem[]; name: string } | null,
      ) => {
        if (!prev) return prev;
        const remaining = prev.items.filter(
          (item) => !succeededKeys.has(itemKey(item)),
        );
        if (remaining.length === prev.items.length) return prev;
        return {
          items: remaining,
          name: prev.name.startsWith("선택한 ")
            ? `선택한 ${remaining.length}개 항목`
            : prev.name,
        };
      };
      if (action === "purge") setPurgeTarget(pruneTarget);
      else setRestoreTarget(pruneTarget);
      router.refresh();
    }
    if (!failure) {
      const succeeded = targets.filter((item) =>
        succeededKeys.has(itemKey(item)),
      );
      const subject =
        succeeded.length === 1
          ? adminToastTarget(succeeded[0].label, "항목")
          : `${succeeded.length}개 항목`;
      adminToast.success(
        action === "restore"
          ? `${subject}을(를) 복구했습니다.`
          : `${subject}을(를) 영구 삭제했습니다.`,
      );
    }
    if (failure) {
      if (action === "purge") setPurgeError(failure);
      else setRestoreError(failure);
      return false;
    }
    return true;
  };

  const requestPurge = (targets: TrashItem[], name: string) => {
    setPurgeError(null);
    setPurgeTarget({ items: targets, name });
  };

  const handlePurgeConfirm = async () => {
    if (!purgeTarget) return;
    const ok = await runAction("purge", purgeTarget.items);
    if (ok) setPurgeTarget(null);
  };

  const requestRestore = (targets: TrashItem[], name: string) => {
    setRestoreError(null);
    setRestoreTarget({ items: targets, name });
  };

  const handleRestoreConfirm = async () => {
    if (!restoreTarget) return;
    const ok = await runAction("restore", restoreTarget.items);
    if (ok) setRestoreTarget(null);
  };

  const chipClass = (active: boolean) =>
    `min-h-10 rounded-full border-[1.5px] px-[13px] text-[13px] font-semibold transition-colors ${
      active
        ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]"
        : "border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]"
    }`;

  return (
    <div>
      <AdminPageHead
        title="복구 관리"
        description={
          canPurge
            ? "삭제한 항목을 복구하거나 영구 삭제합니다. 삭제·복구·영구 삭제 기록은 감사 로그 메뉴에서 확인할 수 있습니다."
            : "자기가 삭제한 항목만 복구할 수 있습니다. 영구 삭제는 관리자만 할 수 있습니다."
        }
      />

      {unavailable && (
        <p className="mb-3.5 rounded-[10px] bg-amber-500/15 px-3.5 py-2.5 text-sm font-medium text-amber-700 dark:text-amber-400">
          복구 관리 기능을 사용하려면 DB 마이그레이션 SQL을 먼저 실행해야
          합니다. SQL 적용 전에는 삭제 항목 조회·복구·영구 삭제를 사용할 수
          없습니다.
        </p>
      )}

      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => changeFilter("전체")}
            className={chipClass(filter === "전체")}
          >
            전체 ({items.length})
          </button>
          {RESOURCE_ORDER.filter(
            (resource) => (resourceCounts.get(resource) ?? 0) > 0,
          ).map((resource) => (
            <button
              key={resource}
              type="button"
              onClick={() => changeFilter(resource)}
              className={chipClass(filter === resource)}
            >
              {RESOURCE_LABELS[resource]} ({resourceCounts.get(resource)})
            </button>
          ))}
        </div>
        <span className="text-[13.5px] text-[var(--muted)]">
          {filter === "전체" ? "총" : "필터 결과"}{" "}
          <b className="text-[var(--ink)]">{filteredItems.length}</b>건
        </span>
        {selectedItems.length > 0 && (
          <div className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                requestRestore(
                  selectedItems,
                  `선택한 ${selectedItems.length}개 항목`,
                )
              }
              className="admin-btn"
            >
              <RotateCcw className="h-4 w-4" aria-hidden />
              선택 복구 ({selectedItems.length})
            </button>
            {canPurge && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  requestPurge(
                    selectedItems,
                    `선택한 ${selectedItems.length}개 항목`,
                  )
                }
                className="admin-btn !border-[var(--danger)]/40 text-[var(--danger-ink)] hover:!border-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                선택 영구 삭제 ({selectedItems.length})
              </button>
            )}
          </div>
        )}
      </div>

      <AdminPanel>
        {trashPageRows.length === 0 ? (
          <AdminEmpty
            message={
              filter === "전체"
                ? "삭제된 항목이 없습니다"
                : "해당 종류의 삭제 항목이 없습니다"
            }
            hint={
              filter === "전체"
                ? "삭제한 항목이 여기에 표시됩니다."
                : "다른 종류를 선택해 보세요."
            }
          />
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
                  <th>종류</th>
                  <th>항목</th>
                  <th>삭제한 사람</th>
                  <th>삭제 일시</th>
                  <th className="text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                {trashPageRows.map((item) => (
                  <tr
                    key={itemKey(item)}
                    data-selected={selectedKeys.has(itemKey(item))}
                  >
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedKeys.has(itemKey(item))}
                        onChange={
                          !canPurge && !item.canRestore
                            ? () => {}
                            : () => handleSelectOne(item)
                        }
                        onClick={
                          !canPurge && !item.canRestore
                            ? (event) => {
                                event.preventDefault();
                                notifyCannotRestore(item);
                              }
                            : undefined
                        }
                        aria-disabled={
                          (!canPurge && !item.canRestore) || undefined
                        }
                        aria-label={`${item.label} 선택`}
                        className={`h-6 w-6 accent-miku-400 ${
                          !canPurge && !item.canRestore
                            ? "cursor-not-allowed opacity-40"
                            : "cursor-pointer"
                        }`}
                      />
                    </td>
                    <td>
                      <AdminBadge>{item.resourceLabel}</AdminBadge>
                    </td>
                    <td>
                      <b className="font-bold">{item.label}</b>
                    </td>
                    <td className="whitespace-nowrap">
                      {item.deletedBy ?? (
                        <span className="text-[var(--muted)]">알 수 없음</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-[var(--muted)]">
                      {formatAdminDateTime(item.deletedAt)}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          aria-disabled={!item.canRestore || undefined}
                          title={
                            item.canRestore
                              ? undefined
                              : "자기가 삭제한 항목만 복구할 수 있습니다"
                          }
                          onClick={() =>
                            item.canRestore
                              ? requestRestore([item], item.label)
                              : notifyCannotRestore(item)
                          }
                          aria-label={`${item.label} 복구`}
                          className={`admin-small-btn ${
                            item.canRestore
                              ? ""
                              : "cursor-not-allowed opacity-40"
                          }`}
                        >
                          복구
                        </button>
                        {canPurge && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => requestPurge([item], item.label)}
                            aria-label={`${item.label} 영구 삭제`}
                            className="admin-small-btn admin-small-btn-danger"
                          >
                            영구 삭제
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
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
              items={trashPageRows.map((item) => ({
                key: itemKey(item),
                title: item.label,
                itemName: item.label,
                meta: <AdminBadge>{item.resourceLabel}</AdminBadge>,
                meta2: (
                  <span>
                    {item.deletedBy ?? "알 수 없음"} · 삭제{" "}
                    {formatAdminDateTime(item.deletedAt)}
                  </span>
                ),
                checked: selectedKeys.has(itemKey(item)),
                checkDisabled: !canPurge && !item.canRestore,
                onCheck: () => handleSelectOne(item),
                checkLabel: `${item.label} 선택`,
                onDisabledAction: () => notifyCannotRestore(item),
                onEdit: () => requestRestore([item], item.label),
                editLabel: "복구",
                editDisabled: !item.canRestore,
                onDelete: canPurge ? () => requestPurge([item], item.label) : undefined,
                deleteLabel: "영구 삭제",
                details: [
                  { label: "종류", value: item.resourceLabel },
                  {
                    label: "삭제한 사람",
                    value: item.deletedBy ?? "알 수 없음",
                  },
                  {
                    label: "삭제 일시",
                    value: formatAdminDateTime(item.deletedAt),
                  },
                ],
              }))}
            />
          </>
        )}
      </AdminPanel>
      <AdminPager
        page={safeTrashPage}
        totalPages={trashTotalPages}
        onPageChange={(page) => {
          setTrashPage(page);
          updateParams({ page: page <= 1 ? null : String(page) });
          setSelectedKeys(new Set());
        }}
      />

      <AdminConfirmModal
        open={purgeTarget !== null}
        title="영구 삭제"
        targetName={purgeTarget?.name}
        description="영구 삭제하면 복구할 수 없습니다."
        loading={busy}
        error={purgeError}
        confirmLabel="영구 삭제"
        loadingLabel="영구 삭제 중..."
        onCancel={() => setPurgeTarget(null)}
        onConfirm={handlePurgeConfirm}
      />
      <AdminConfirmModal
        open={restoreTarget !== null}
        title="복구"
        targetName={restoreTarget?.name}
        description="복구하시겠습니까? 원래 목록으로 돌아가 다시 표시됩니다."
        loading={busy}
        error={restoreError}
        confirmLabel="복구"
        loadingLabel="복구 중..."
        confirmTone="primary"
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleRestoreConfirm}
      />
    </div>
  );
}
