import { AdminDashboardSkeleton } from "@/components/admin/AdminSkeletons";

/**
 * 대시보드(/admin) 로딩 스켈레톤.
 * admin/layout의 children으로 AdminShell 본문 안에서만 렌더링된다.
 * 관리 화면(/admin/*)은 각 세그먼트의 loading.tsx가 목록용을 쓴다.
 */
export default function AdminDashboardLoading() {
  return <AdminDashboardSkeleton />;
}
