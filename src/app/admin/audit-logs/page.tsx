import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import { listAuditLogs } from "@/lib/auditLog";
import AuditLogManagementClient from "@/components/AuditLogManagementClient";
import AccessDenied from "@/components/AccessDenied";

/** 감사 로그는 관리자(ADMIN) 전용이다. */
export default async function AuditLogManagementPage() {
  const session = await getCachedSession();

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/audit-logs");
  }
  if (session.user.role !== "ADMIN") {
    return <AccessDenied />;
  }

  const auditLogs = await listAuditLogs(100);

  return <AuditLogManagementClient initialAuditLogs={auditLogs} />;
}
