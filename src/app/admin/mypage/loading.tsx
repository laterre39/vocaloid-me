import { AdminLoadingFrame } from "@/components/admin/AdminSkeletons";
import { MemberProfileSkeleton } from "@/components/MemberProfileSkeleton";

/**
 * 어드민 회원 정보 로딩 스켈레톤 (중앙 정렬 본문, 로그아웃 행 없음).
 * 권한이 없으면 스켈레톤 대신 접근 권한 카드가 뜬다 (AdminLoadingFrame).
 */
export default function AdminMyPageLoading() {
  return (
    <AdminLoadingFrame>
      <MemberProfileSkeleton variant="admin" />
    </AdminLoadingFrame>
  );
}
