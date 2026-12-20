import { AdminListSkeleton, AdminLoadingFrame } from "@/components/admin/AdminSkeletons";

/**
 * 관리 화면 로딩 스켈레톤 (제목 + 검색/필터 + 표).
 * admin/layout의 children으로 AdminShell 본문, 권한이 없으면 사이트 컨텐츠 영역 안에서 렌더링된다.
 */
export default function AdminListLoading() {
  return (
    <AdminLoadingFrame>
      <AdminListSkeleton />
    </AdminLoadingFrame>
  );
}
