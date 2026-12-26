"use client";

import { useMemo, useState } from "react";
import {
  ADMIN_PAGE_SIZE,
  AdminBadge,
  AdminEmpty,
  AdminMobileList,
  AdminPageHead,
  AdminPager,
  AdminPanel,
  AdminToolbar,
} from "@/components/admin/AdminUI";
import {
  RESOURCE_LABELS,
  formatAdminDateTime,
} from "@/components/admin/trashAuditShared";
import type { AuditLogEntry } from "@/lib/auditLog";
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from "@/hooks/useUrlListState";


const AUDIT_ACTION_LABELS: Record<string, string> = {
  create: "생성",
  update: "수정",
  delete: "삭제",
  restore: "복구",
  purge: "영구 삭제",
  "cache-clear": "캐시 비우기",
};

const AUDIT_ACTION_TONES: Record<
  string,
  "neutral" | "warn" | "mint" | "pink" | "danger"
> = {
  create: "mint",
  update: "pink",
  delete: "warn",
  restore: "mint",
  purge: "danger",
  "cache-clear": "warn",
};

interface AuditLogManagementClientProps {
  initialAuditLogs: AuditLogEntry[];
}

export default function AuditLogManagementClient({
  initialAuditLogs,
}: AuditLogManagementClientProps) {
  const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
  const [page, setPage] = useState(() =>
    parsePageParam(initialParams.get("page")),
  );
  useUrlChangeEffect(onUrlChange, (params) =>
    setPage(parsePageParam(params.get("page"))),
  );

  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("전체");

  const filteredLogs = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return initialAuditLogs.filter((log) => {
      if (actionFilter !== "전체" && log.action !== actionFilter) {
        return false;
      }
      if (!keyword) return true;
      return [log.label, log.details, log.actorName, log.actorEmail]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(keyword));
    });
  }, [initialAuditLogs, query, actionFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredLogs.length / ADMIN_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () =>
      filteredLogs.slice(
        (safePage - 1) * ADMIN_PAGE_SIZE,
        safePage * ADMIN_PAGE_SIZE,
      ),
    [filteredLogs, safePage],
  );

  const resetPage = () => {
    setPage(1);
    updateParams({ page: null });
  };

  return (
    <div>
      <AdminPageHead
        title="감사 로그"
        description="콘텐츠 생성·수정·삭제·복구·영구 삭제 기록을 확인합니다. 최근 500건까지 표시됩니다."
      />

      <AdminToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          resetPage();
        }}
        placeholder="항목·행위자 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "create", label: "생성" },
          { value: "update", label: "수정" },
          { value: "delete", label: "삭제" },
          { value: "restore", label: "복구" },
          { value: "purge", label: "영구 삭제" },
          { value: "cache-clear", label: "캐시 비우기" },
        ]}
        filter={actionFilter}
        onFilterChange={(value) => {
          setActionFilter(value);
          resetPage();
        }}
        total={filteredLogs.length}
      />

      <AdminPanel>
        {pageRows.length === 0 ? (
          <AdminEmpty
            message="감사 로그가 없습니다"
            hint="생성·수정·삭제·복구·영구 삭제 기록이 여기에 표시됩니다."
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
                {pageRows.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap text-[var(--muted)]">
                      {formatAdminDateTime(log.createdAt)}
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
                        {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                      </AdminBadge>
                    </td>
                    <td>
                      <AdminBadge>
                        {RESOURCE_LABELS[log.resource] ?? log.resource}
                      </AdminBadge>
                    </td>
                    <td>
                      {log.label}
                      {log.details && (
                        <span className="block text-[12.5px] text-[var(--muted)]">
                          {log.details}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <AdminMobileList
              items={pageRows.map((log) => ({
                key: log.id,
                title: log.label ?? "-",
                meta: (
                  <>
                    <AdminBadge tone={AUDIT_ACTION_TONES[log.action]}>
                      {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                    </AdminBadge>
                    <AdminBadge>
                      {RESOURCE_LABELS[log.resource] ?? log.resource}
                    </AdminBadge>
                  </>
                ),
                details: log.details
                  ? [{ label: "변경 항목", value: log.details }]
                  : undefined,
                meta2: (
                  <span className="min-w-0 truncate">
                    {formatAdminDateTime(log.createdAt)}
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
        page={safePage}
        totalPages={totalPages}
        onPageChange={(nextPage) => {
          setPage(nextPage);
          updateParams({ page: nextPage <= 1 ? null : String(nextPage) });
        }}
      />
    </div>
  );
}
