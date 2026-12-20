import { AdminDashboardSkeleton, AdminLoadingFrame } from "@/components/admin/AdminSkeletons";

/**
 * 대시보드(/admin) 로딩 스켈레톤.
 * 권한이 하나도 없으면 스켈레톤 대신 접근 권한 카드가 뜬다 (AdminLoadingFrame).
 * 관리 화면(/admin/*)은 각 세그먼트의 loading.tsx가 목록용을 쓴다.
 */
export default function AdminDashboardLoading() {
  return (
    <AdminLoadingFrame>
      <AdminDashboardSkeleton />
    </AdminLoadingFrame>
  );
}
