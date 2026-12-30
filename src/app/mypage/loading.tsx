import { MemberProfileSkeleton } from "@/components/MemberProfileSkeleton";

/** 회원 정보 로딩 스켈레톤 (커버 밴드 + 아바타 + 수정 폼 카드 + 로그아웃 행). */
export default function MyPageLoading() {
  return <MemberProfileSkeleton variant="site" />;
}
