export interface SiteOrderFields {
  id: number;
  order: number;
  show: boolean;
}

/**
 * 사이트 표시 순서.
 * 푸터 노출 항목은 지정 순서(order)대로 먼저 오고,
 * 전체 보기만 항목은 기존 순서대로 그 뒤에 온다.
 * 순서 조정은 푸터 노출 항목만 대상으로 한다.
 */
export function sortSites<T extends SiteOrderFields>(sites: T[]): T[] {
  const footer = sites
    .filter((site) => site.show)
    .sort((a, b) => a.order - b.order || b.id - a.id);
  const rest = sites
    .filter((site) => !site.show)
    .sort((a, b) => a.order - b.order || b.id - a.id);
  return [...footer, ...rest];
}
