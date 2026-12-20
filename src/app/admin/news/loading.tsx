import { AdminListSkeleton } from "@/components/admin/AdminSkeletons";

/**
 * 관리 화면 로딩 스켈레톤 (제목 + 검색/필터 + 표).
 * admin/layout의 children으로 AdminShell 본문 안에서만 렌더링된다.
 */
export default function AdminListLoading() {
  return <AdminListSkeleton />;
}
