/** 메인 위젯에 바로 표시할 커뮤니티 최대 개수 (2열 × 3행). */
export const MAX_FEATURED_COMMUNITIES = 6;

export interface CommunityOrderFields {
  id: number;
  order: number;
  is_featured: boolean;
}

/**
 * 메인 위젯 표시 순서.
 * 메인 노출 지정 항목은 지정 순서(order)대로 먼저 오고,
 * 더보기 항목은 등록 최신순(id 내림차순)으로 그 뒤에 온다.
 */
export function sortCommunities<T extends CommunityOrderFields>(
  communities: T[],
): T[] {
  const featured = communities
    .filter((community) => community.is_featured)
    .sort((a, b) => a.order - b.order || b.id - a.id);
  const rest = communities
    .filter((community) => !community.is_featured)
    .sort((a, b) => b.id - a.id);
  return [...featured, ...rest];
}

/**
 * is_featured 컬럼 SQL 실행 전 폴백.
 * 기존 표시 방식(순서 앞 6개가 메인에 바로 표시)을 그대로 재현한다.
 * 입력은 order 오름차순·id 내림차순으로 정렬된 목록이어야 한다.
 */
export function withLegacyFeatured<T extends { id: number; order: number }>(
  communities: T[],
): Array<T & { is_featured: boolean }> {
  return communities.map((community, index) => ({
    ...community,
    is_featured: index < MAX_FEATURED_COMMUNITIES,
  }));
}
