import { AdminListSkeleton, AdminLoadingFrame } from "@/components/admin/AdminSkeletons";

/**
 * 관리 화면 로딩 스켈레톤 (제목 + 검색/필터 + 목록(모바일 리스트/데스크톱 표)).
 * 권한이 없으면 스켈레톤 대신 접근 권한 카드가 뜬다 (AdminLoadingFrame).
 */
export default function AdminListLoading() {
  return (
    <AdminLoadingFrame requiredPermission="promoPopups">
      <AdminListSkeleton />
    </AdminLoadingFrame>
  );
}
