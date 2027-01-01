export type PaginationItem = number | "ellipsis";

/**
 * 공통 페이지네이션 표시 항목.
 * 전체 7페이지 이하는 전부, 그 이상은 최대 7칸
 * (첫/마지막 + 현재 주변 + 말줄임)으로 줄인다.
 */
export function paginationItems(
  currentPage: number,
  totalPages: number,
): PaginationItem[] {
  if (totalPages <= 1) return [];
  const page = Math.min(Math.max(currentPage, 1), totalPages);
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (page <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", totalPages];
  }
  if (page >= totalPages - 3) {
    return [
      1,
      "ellipsis",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }
  return [1, "ellipsis", page - 1, page, page + 1, "ellipsis", totalPages];
}
