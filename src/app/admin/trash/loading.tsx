import { getCachedSession } from "@/lib/session";
import { AdminListSkeleton } from "@/components/admin/AdminSkeletons";
import AccessDenied from "@/components/AccessDenied";
import { hasAnyPermission } from "@/lib/permissions";

/**
 * 삭제 관리 로딩 스켈레톤.
 * 삭제 관리는 특정 기능 권한이 아니라 권한 1개 이상이면 볼 수 있어
 * AdminLoadingFrame 대신 hasAnyPermission으로 직접 판정한다.
 * 권한이 없으면 스켈레톤 대신 접근 권한 카드를 보여준다.
 */
export default async function AdminTrashLoading() {
  const session = await getCachedSession();
  if (!session) return null;

  if (!hasAnyPermission(session.user)) {
    return (
      <AccessDenied inAdminShell={hasAnyPermission(session.user)} loggedIn />
    );
  }
  return <AdminListSkeleton />;
}
