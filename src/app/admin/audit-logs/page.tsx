import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import { listAuditLogs } from "@/lib/auditLog";
import AuditLogManagementClient from "@/components/AuditLogManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasAnyPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "감사 로그 관리",
};

/** 감사 로그는 권한이 하나라도 있는 에디터도 볼 수 있다. */
export default async function AuditLogManagementPage() {
  const session = await getCachedSession();

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/audit-logs");
  }
  if (!hasAnyPermission(session.user)) {
    return <AccessDenied />;
  }

  const auditLogs = await listAuditLogs(500);

  return <AuditLogManagementClient initialAuditLogs={auditLogs} />;
}
