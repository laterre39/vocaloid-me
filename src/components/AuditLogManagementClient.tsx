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
  delete: "삭제",
  restore: "복구",
  purge: "영구 삭제",
  "cache-clear": "캐시 비우기",
};

const AUDIT_ACTION_TONES: Record<string, "warn" | "mint" | "danger"> = {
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

  const totalPages = Math.max(
    1,
    Math.ceil(initialAuditLogs.length / ADMIN_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () =>
      initialAuditLogs.slice(
        (safePage - 1) * ADMIN_PAGE_SIZE,
        safePage * ADMIN_PAGE_SIZE,
      ),
    [initialAuditLogs, safePage],
  );

  return (
    <div>
      <AdminPageHead
        title="감사 로그"
        description="콘텐츠 삭제·복구·영구 삭제 기록을 확인합니다. 최근 100건까지 표시됩니다."
      />

      <AdminPanel>
        {pageRows.length === 0 ? (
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
                    <td>{log.label}</td>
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
