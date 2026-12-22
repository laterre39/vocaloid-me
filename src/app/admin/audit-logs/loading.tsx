import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { AdminListSkeleton } from "@/components/admin/AdminSkeletons";
import AccessDenied from "@/components/AccessDenied";
import { hasAnyPermission } from "@/lib/permissions";

/**
 * 감사 로그 로딩 스켈레톤.
 * AdminLoadingFrame은 기능 권한(AdminPermission) 기준이라 ADMIN 전용인
 * 감사 로그에는 맞지 않아, 같은 방식으로 역할만 직접 판정한다.
 * 관리자가 아니면 스켈레톤 대신 접근 권한 카드를 보여준다.
 */
export default async function AdminAuditLogsLoading() {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  if (session.user.role !== "ADMIN") {
    return (
      <AccessDenied inAdminShell={hasAnyPermission(session.user)} loggedIn />
    );
  }
  return <AdminListSkeleton />;
}
