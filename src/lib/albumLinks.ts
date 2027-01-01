/**
 * 앨범 링크 후보 선별과 표시 순서.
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

export interface AlbumDisplayLink {
  description: string;
  url: string;
}

/**
 * 플랫폼 버튼 표시 순서. 유명 스트리밍을 먼저 두고, 다운로드·구매처와
 * 그 밖의 스토어는 뒤에 둔다. 이름이 달라도 주소 도메인으로 알아본다.
 */
const ALBUM_LINK_PRIORITY: Array<{
  names: string[];
  hosts: string[];
}> = [
  { names: ['spotify'], hosts: ['open.spotify.com', 'spotify.com'] },
  { names: ['applemusic'], hosts: ['music.apple.com'] },
  { names: ['itunes'], hosts: ['itunes.apple.com'] },
  { names: ['youtubemusic'], hosts: ['music.youtube.com'] },
  { names: ['amazonmusic'], hosts: ['music.amazon.'] },
  { names: ['melon', '멜론'], hosts: ['melon.com'] },
  { names: ['bugs', '벅스'], hosts: ['music.bugs.co.kr', 'bugs.co.kr'] },
  { names: ['genie', '지니'], hosts: ['genie.co.kr'] },
  { names: ['flo', '플로'], hosts: ['music-flo.com'] },
  { names: ['vibe', '바이브'], hosts: ['vibe.naver.com'] },
  { names: ['deezer'], hosts: ['deezer.com'] },
  { names: ['tidal'], hosts: ['tidal.com'] },
  { names: ['kkbox'], hosts: ['kkbox.com'] },
  { names: ['linemusic'], hosts: ['music.line.me'] },
  { names: ['awa'], hosts: ['awa.fm'] },
  { names: ['qobuz'], hosts: ['qobuz.com'] },
  { names: ['mora'], hosts: ['mora.jp'] },
  { names: ['ototoy'], hosts: ['ototoy.jp'] },
  { names: ['karent'], hosts: ['karent.jp'] },
  { names: ['bandcamp'], hosts: ['bandcamp.com'] },
  { names: ['booth'], hosts: ['booth.pm'] },
  { names: ['dizzylab'], hosts: ['dizzylab.net'] },
  { names: ['amazon'], hosts: ['amazon.'] },
  { names: ['youtube'], hosts: ['youtube.com', 'youtu.be'] },
];

function albumLinkPriority(link: AlbumDisplayLink): number {
  const name = link.description.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
  let host = '';
  try {
    host = new URL(link.url).hostname.toLowerCase();
  } catch {
    host = '';
  }
  const index = ALBUM_LINK_PRIORITY.findIndex(
    (platform) =>
      platform.names.some((candidate) => name.includes(candidate)) ||
      platform.hosts.some(
        (candidate) => host === candidate || host.includes(candidate),
      ),
  );
  return index === -1 ? ALBUM_LINK_PRIORITY.length : index;
}

/** 저장 순서를 유지하면서 플랫폼 유명세 순으로만 재배열한다. */
export function sortAlbumLinks<T extends AlbumDisplayLink>(links: T[]): T[] {
  return links
    .map((link, index) => ({ link, index, priority: albumLinkPriority(link) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(({ link }) => link);
}

/**
 * 버튼 너비 목록이 최대 행 수 안에 들어가는지 flex-wrap 방식으로 계산한다.
 * 넘치면 더보기 버튼 너비까지 포함해 보여줄 개수를 정한다.
 */
export function visibleAlbumLinkCount(
  itemWidths: number[],
  containerWidth: number,
  gap: number,
  maxRows: number,
  overflowWidth: (hiddenCount: number) => number,
): number {
  if (itemWidths.length === 0 || containerWidth <= 0) return itemWidths.length;

  const rowsFor = (widths: number[]) => {
    let rows = 1;
    let used = 0;
    for (const rawWidth of widths) {
      const width = Math.min(rawWidth, containerWidth);
      if (used > 0 && used + gap + width > containerWidth) {
        rows += 1;
        used = width;
      } else {
        used += (used > 0 ? gap : 0) + width;
      }
    }
    return rows;
  };

  if (rowsFor(itemWidths) <= maxRows) return itemWidths.length;

  for (let count = itemWidths.length - 1; count >= 1; count -= 1) {
    const widths = [
      ...itemWidths.slice(0, count),
      overflowWidth(itemWidths.length - count),
    ];
    if (rowsFor(widths) <= maxRows) return count;
  }
  return 1;
}
