import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { listAuditLogs } from "@/lib/auditLog";
import AuditLogManagementClient from "@/components/AuditLogManagementClient";
import AccessDenied from "@/components/AccessDenied";

/** 감사 로그는 관리자(ADMIN) 전용이다. */
export default async function AuditLogManagementPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/audit-logs");
  }
  if (session.user.role !== "ADMIN") {
    return <AccessDenied />;
  }

  const auditLogs = await listAuditLogs(100);

  return <AuditLogManagementClient initialAuditLogs={auditLogs} />;
}
