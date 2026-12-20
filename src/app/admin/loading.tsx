import { AdminDashboardSkeleton, AdminLoadingFrame } from "@/components/admin/AdminSkeletons";

/**
 * 대시보드(/admin) 로딩 스켈레톤.
 * admin/layout의 children으로 AdminShell 본문, 권한이 없으면 사이트 컨텐츠 영역 안에서 렌더링된다.
 * 관리 화면(/admin/*)은 각 세그먼트의 loading.tsx가 목록용을 쓴다.
 */
export default function AdminDashboardLoading() {
  return (
    <AdminLoadingFrame>
      <AdminDashboardSkeleton />
    </AdminLoadingFrame>
  );
}
