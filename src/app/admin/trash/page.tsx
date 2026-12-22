import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { listTrash } from "@/lib/softDelete";
import { listAuditLogs } from "@/lib/auditLog";
import TrashManagementClient from "@/components/TrashManagementClient";
import AccessDenied from "@/components/AccessDenied";

/** 휴지통·감사 로그는 관리자(ADMIN) 전용이다. */
export default async function TrashManagementPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/trash");
  }
  if (session.user.role !== "ADMIN") {
    return <AccessDenied />;
  }

  const [{ items, unavailable }, auditLogs] = await Promise.all([
    listTrash(),
    listAuditLogs(100),
  ]);

  return (
    <TrashManagementClient
      initialItems={items}
      initialAuditLogs={auditLogs}
      unavailable={unavailable}
    />
  );
}
