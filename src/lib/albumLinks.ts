/**
 * 앨범 링크 후보 선별.
 *
 * 어드민 폼 선택지는 VocaDB 웹링크 중 참조(Reference, 위키 등
 * 참고용)와 비활성 링크만 빼고 전부 보여준다. 앨범 페이지 버튼은
 * 폼에서 체크·직접 추가해 저장한 링크만 표시하므로, 후보를 여기서
 * 임의로 줄이면 운영자가 고를 수 없는 링크가 생긴다.
 */

export interface AlbumLinkCandidate {
  description: string;
  url: string;
  /** VocaDB 웹링크 분류 (Commercial/Official/Other 등). */
  category: string;
}

export interface VocaDbWebLink {
  category: string;
  description: string;
  url: string;
  disabled?: boolean;
}

export function selectAlbumLinkCandidates(
  webLinks: VocaDbWebLink[] | null | undefined,
): AlbumLinkCandidate[] {
  const links: AlbumLinkCandidate[] = [];
  const seenUrls = new Set<string>();
  for (const link of Array.isArray(webLinks) ? webLinks : []) {
    if (link.disabled || link.category === 'Reference') continue;
    if (!link.description || !link.url) continue;
    // 같은 이름이라도 주소가 다르면 별개 링크로 보여준다.
    if (seenUrls.has(link.url)) continue;
    seenUrls.add(link.url);
    links.push({
      description: link.description,
      url: link.url,
      category: link.category,
    });
  }
  return links;
}

/** 폼 행에 표시할 분류 라벨. */
export function albumLinkCategoryLabel(category: string): string {
  switch (category) {
    case 'Commercial':
      return '구매·스트리밍';
    case 'Official':
      return '공식';
    case 'Other':
      return '기타';
    default:
      return category;
  }
}
