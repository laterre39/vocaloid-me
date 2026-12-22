"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2 } from "lucide-react";
import {
  ADMIN_PAGE_SIZE,
  AdminBadge,
  AdminConfirmModal,
  AdminEmpty,
  AdminError,
  AdminMobileList,
  AdminPageHead,
  AdminPager,
  AdminPanel,
  AdminSelectAllCheckbox,
  adminErrorMessage,
} from "@/components/admin/AdminUI";
import type { SoftDeleteResource, TrashItem } from "@/lib/softDelete";
import type { AuditLogEntry } from "@/lib/auditLog";

const RESOURCE_LABELS: Record<string, string> = {
  picks: "추천곡",
  playlists: "플레이리스트",
  albums: "앨범",
  events: "이벤트",
  news: "뉴스",
  birthdays: "생일",
  promoPopups: "홍보 팝업",
  communities: "커뮤니티",
  sites: "사이트",
};

const RESOURCE_ORDER = Object.keys(RESOURCE_LABELS) as SoftDeleteResource[];

const AUDIT_ACTION_LABELS: Record<AuditLogEntry["action"], string> = {
  delete: "삭제",
  restore: "복구",
  purge: "영구 삭제",
};

const AUDIT_ACTION_TONES: Record<
  AuditLogEntry["action"],
  "warn" | "mint" | "danger"
> = {
  delete: "warn",
  restore: "mint",
  purge: "danger",
};

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function itemKey(item: TrashItem): string {
  return `${item.resource}:${item.id}`;
}

interface TrashManagementClientProps {
  initialItems: TrashItem[];
  initialAuditLogs: AuditLogEntry[];
  /** 삭제 일시 컬럼 마이그레이션이 아직 적용되지 않아 휴지통을 쓸 수 없는 상태 */
  unavailable: boolean;
}

export default function TrashManagementClient({
  initialItems,
  initialAuditLogs,
  unavailable,
}: TrashManagementClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"trash" | "audit">("trash");
  const [items, setItems] = useState(initialItems);
  const [auditLogs, setAuditLogs] = useState(initialAuditLogs);
  const [filter, setFilter] = useState<"전체" | SoftDeleteResource>("전체");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [trashPage, setTrashPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<{
    items: TrashItem[];
    name: string;
  } | null>(null);
  const [purgeError, setPurgeError] = useState<string | null>(null);

  // router.refresh()로 새 서버 데이터가 오면 로컬 목록을 맞춘다.
  const prevInitialRef = useRef({ initialItems, initialAuditLogs });
  useEffect(() => {
    if (prevInitialRef.current.initialItems !== initialItems) {
      setItems(initialItems);
    }
    if (prevInitialRef.current.initialAuditLogs !== initialAuditLogs) {
      setAuditLogs(initialAuditLogs);
    }
    prevInitialRef.current = { initialItems, initialAuditLogs };
  }, [initialItems, initialAuditLogs]);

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

  const auditTotalPages = Math.max(
    1,
    Math.ceil(auditLogs.length / ADMIN_PAGE_SIZE),
  );
  const safeAuditPage = Math.min(auditPage, auditTotalPages);
  const auditPageRows = auditLogs.slice(
    (safeAuditPage - 1) * ADMIN_PAGE_SIZE,
    safeAuditPage * ADMIN_PAGE_SIZE,
  );

  const selectedItems = useMemo(
    () => items.filter((item) => selectedKeys.has(itemKey(item))),
    [items, selectedKeys],
  );
  const isAllSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => selectedKeys.has(itemKey(item)));
  const isSomeSelected =
    filteredItems.some((item) => selectedKeys.has(itemKey(item))) &&
    !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedKeys(
      checked ? new Set(filteredItems.map(itemKey)) : new Set(),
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
      router.refresh();
    }
    if (failure) {
      if (action === "purge") setPurgeError(failure);
      else setBannerError(failure);
      return false;
    }
    return true;
  };

  const requestPurge = (targets: TrashItem[], name: string) => {
    setBannerError(null);
    setPurgeError(null);
    setPurgeTarget({ items: targets, name });
  };

  const handlePurgeConfirm = async () => {
    if (!purgeTarget) return;
    const ok = await runAction("purge", purgeTarget.items);
    if (ok) setPurgeTarget(null);
  };

  const handleRestore = async (targets: TrashItem[]) => {
    setBannerError(null);
    await runAction("restore", targets);
  };

  const chipClass = (active: boolean) =>
    `min-h-9 rounded-full border-[1.5px] px-[13px] text-[13px] font-semibold transition-colors ${
      active
        ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]"
        : "border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]"
    }`;

  return (
    <div>
      <AdminPageHead
        title="휴지통"
        description="삭제한 항목을 복구하거나 영구 삭제합니다. 삭제·복구·영구 삭제 기록은 감사 로그에서 확인할 수 있습니다."
      />

      {unavailable && (
        <p className="mb-3.5 rounded-[10px] bg-amber-500/15 px-3.5 py-2.5 text-sm font-medium text-amber-700 dark:text-amber-400">
          휴지통 기능을 사용하려면 DB 마이그레이션 SQL을 먼저 실행해야
          합니다. SQL 적용 전에는 삭제 항목 조회·복구·영구 삭제를 사용할 수
          없습니다.
        </p>
      )}

      <div className="mb-3.5 flex flex-wrap gap-1.5" role="tablist" aria-label="휴지통 화면 전환">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "trash"}
          onClick={() => setTab("trash")}
          className={chipClass(tab === "trash")}
        >
          휴지통
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "audit"}
          onClick={() => setTab("audit")}
          className={chipClass(tab === "audit")}
        >
          감사 로그
        </button>
      </div>

      {bannerError && (
        <div className="mb-3.5">
          <AdminError error={bannerError} />
        </div>
      )}

      {tab === "trash" ? (
        <>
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
                  onClick={() => handleRestore(selectedItems)}
                  className="admin-btn"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  선택 복구 ({selectedItems.length})
                </button>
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
              </div>
            )}
          </div>

          <AdminPanel>
            {trashPageRows.length === 0 ? (
              <AdminEmpty
                message={
                  filter === "전체"
                    ? "휴지통이 비어 있습니다"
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
                          ariaLabel={
                            filter === "전체"
                              ? "전체 선택"
                              : "필터 결과 전체 선택"
                          }
                          className="h-[18px] w-[18px] cursor-pointer accent-miku-400"
                        />
                      </th>
                      <th>종류</th>
                      <th>항목</th>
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
                            onChange={() => handleSelectOne(item)}
                            aria-label={`${item.label} 선택`}
                            className="h-[18px] w-[18px] cursor-pointer accent-miku-400"
                          />
                        </td>
                        <td>
                          <AdminBadge>{item.resourceLabel}</AdminBadge>
                        </td>
                        <td>
                          <b className="font-bold">{item.label}</b>
                        </td>
                        <td className="whitespace-nowrap text-[var(--muted)]">
                          {formatDateTime(item.deletedAt)}
                        </td>
                        <td>
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRestore([item])}
                              className="admin-small-btn"
                            >
                              복구
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => requestPurge([item], item.label)}
                              className="admin-small-btn admin-small-btn-danger"
                            >
                              영구 삭제
                            </button>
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
                    label:
                      filter === "전체"
                        ? "전체 선택"
                        : "필터 결과 전체 선택",
                  }}
                  items={trashPageRows.map((item) => ({
                    key: itemKey(item),
                    title: item.label,
                    meta: <AdminBadge>{item.resourceLabel}</AdminBadge>,
                    meta2: (
                      <span>삭제 {formatDateTime(item.deletedAt)}</span>
                    ),
                    checked: selectedKeys.has(itemKey(item)),
                    onCheck: () => handleSelectOne(item),
                    checkLabel: `${item.label} 선택`,
                    onEdit: () => handleRestore([item]),
                    editLabel: "복구",
                    onDelete: () => requestPurge([item], item.label),
                    deleteLabel: "영구 삭제",
                    details: [
                      { label: "종류", value: item.resourceLabel },
                      {
                        label: "삭제 일시",
                        value: formatDateTime(item.deletedAt),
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
            onPageChange={setTrashPage}
          />
        </>
      ) : (
        <>
          <AdminPanel>
            {auditPageRows.length === 0 ? (
              <AdminEmpty
                message="감사 로그가 없습니다"
                hint="삭제·복구·영구 삭제 기록이 여기에 표시됩니다."
              />
            ) : (
              <>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>일시</th>
                      <th>행위자</th>
                      <th>동작</th>
                      <th>종류</th>
                      <th>항목</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditPageRows.map((log) => (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap text-[var(--muted)]">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td>
                          <b className="font-bold">
                            {log.actorName || log.actorEmail || "-"}
                          </b>
                          {log.actorName && log.actorEmail && (
                            <span className="ml-2 text-[13px] text-[var(--muted)]">
                              {log.actorEmail}
                            </span>
                          )}
                        </td>
                        <td>
                          <AdminBadge tone={AUDIT_ACTION_TONES[log.action]}>
                            {AUDIT_ACTION_LABELS[log.action]}
                          </AdminBadge>
                        </td>
                        <td>
                          <AdminBadge>
                            {RESOURCE_LABELS[log.resource] ?? log.resource}
                          </AdminBadge>
                        </td>
                        <td>{log.label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <AdminMobileList
                  items={auditPageRows.map((log) => ({
                    key: log.id,
                    title: log.label,
                    meta: (
                      <>
                        <AdminBadge tone={AUDIT_ACTION_TONES[log.action]}>
                          {AUDIT_ACTION_LABELS[log.action]}
                        </AdminBadge>
                        <AdminBadge>
                          {RESOURCE_LABELS[log.resource] ?? log.resource}
                        </AdminBadge>
                      </>
                    ),
                    meta2: (
                      <span className="min-w-0 truncate">
                        {formatDateTime(log.createdAt)}
                        {" · "}
                        {log.actorName || log.actorEmail || "-"}
                        {log.actorName && log.actorEmail
                          ? ` (${log.actorEmail})`
                          : ""}
                      </span>
                    ),
                  }))}
                />
              </>
            )}
          </AdminPanel>
          <AdminPager
            page={safeAuditPage}
            totalPages={auditTotalPages}
            onPageChange={setAuditPage}
          />
        </>
      )}

      <AdminConfirmModal
        open={purgeTarget !== null}
        title="영구 삭제"
        targetName={purgeTarget?.name}
        description="영구 삭제하면 복구할 수 없습니다."
        loading={busy}
        error={purgeError}
        onCancel={() => setPurgeTarget(null)}
        onConfirm={handlePurgeConfirm}
      />
    </div>
  );
}
