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
 * 플랫폼 버튼 표시 순서. 유튜브를 맨 앞에 두고 유명 스트리밍을 먼저,
 * 다운로드·구매처와 그 밖의 스토어는 뒤에 둔다. 이름이 달라도 주소
 * 도메인으로 알아본다.
 *
 * `famous`인 플랫폼만 접힌 상태에서 바로 보여주고, 나머지는 개수와
 * 무관하게 더보기 뒤로 숨긴다. 유명 플랫폼만으로 2줄을 넘으면 그
 * 초과분도 더보기 뒤로 넘어간다.
 */
const ALBUM_LINK_PRIORITY: Array<{
  names: string[];
  hosts: string[];
  famous?: boolean;
}> = [
  { names: ['youtube'], hosts: ['youtube.com', 'youtu.be'], famous: true },
  { names: ['youtubemusic'], hosts: ['music.youtube.com'], famous: true },
  { names: ['spotify'], hosts: ['open.spotify.com', 'spotify.com'], famous: true },
  { names: ['applemusic'], hosts: ['music.apple.com'], famous: true },
  { names: ['itunes'], hosts: ['itunes.apple.com'], famous: true },
  { names: ['amazonmusic'], hosts: ['music.amazon.'], famous: true },
  { names: ['melon', '멜론'], hosts: ['melon.com'], famous: true },
  { names: ['bugs', '벅스'], hosts: ['music.bugs.co.kr', 'bugs.co.kr'], famous: true },
  { names: ['genie', '지니'], hosts: ['genie.co.kr'], famous: true },
  { names: ['flo', '플로'], hosts: ['music-flo.com'], famous: true },
  { names: ['vibe', '바이브'], hosts: ['vibe.naver.com'], famous: true },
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
];

/**
 * 링크가 어느 플랫폼인지 찾는다. 'YouTube Music'이 'youtube'에도,
 * 'Amazon Music'이 'amazon'에도 걸리므로 더 구체적인(긴) 이름·호스트
 * 일치를 우선한다.
 */
function albumLinkPlatformIndex(link: AlbumDisplayLink): number {
  const name = link.description.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
  let host = '';
  try {
    host = new URL(link.url).hostname.toLowerCase();
  } catch {
    host = '';
  }
  let bestIndex = -1;
  let bestScore = 0;
  ALBUM_LINK_PRIORITY.forEach((platform, index) => {
    let score = 0;
    for (const candidate of platform.names) {
      if (name.includes(candidate)) score = Math.max(score, candidate.length);
    }
    for (const candidate of platform.hosts) {
      if (host === candidate || host.includes(candidate)) {
        score = Math.max(score, candidate.length);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex;
}

function albumLinkPriority(link: AlbumDisplayLink): number {
  const index = albumLinkPlatformIndex(link);
  return index === -1 ? ALBUM_LINK_PRIORITY.length : index;
}

/** 접힌 상태에서 바로 보여줄 유명 플랫폼 링크인지. */
export function isFamousAlbumLink(link: AlbumDisplayLink): boolean {
  const index = albumLinkPlatformIndex(link);
  return index !== -1 && Boolean(ALBUM_LINK_PRIORITY[index].famous);
}

/** 저장 순서를 유지하면서 플랫폼 유명세 순으로만 재배열한다. */
export function sortAlbumLinks<T extends AlbumDisplayLink>(links: T[]): T[] {
  return links
    .map((link, index) => ({ link, index, priority: albumLinkPriority(link) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map(({ link }) => link);
}

/**
 * 접힌 상태에서 보여줄 버튼 개수를 정한다.
 *
 * `candidateWidths`는 바로 보여줄 후보(유명 플랫폼)의 너비 목록이고,
 * `totalCount`는 더보기 뒤에 숨은 것까지 포함한 전체 개수다. 후보가
 * 전부 2줄 안에 들어가도 숨은 링크가 있으면 더보기 버튼이 필요하므로,
 * 더보기 버튼까지 포함해 최대 행 수를 넘지 않는 개수만 남긴다.
 * 후보가 아닌 링크는 너비가 남아도 보여주지 않는다.
 */
export function visibleAlbumLinkCount(
  candidateWidths: number[],
  totalCount: number,
  containerWidth: number,
  gap: number,
  maxRows: number,
  overflowWidth: (hiddenCount: number) => number,
): number {
  if (candidateWidths.length === 0) return 0;
  if (containerWidth <= 0) return candidateWidths.length;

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

  // 숨은 링크가 없고 후보가 전부 들어가면 더보기 없이 전부 보여준다.
  if (
    totalCount <= candidateWidths.length &&
    rowsFor(candidateWidths) <= maxRows
  ) {
    return candidateWidths.length;
  }

  for (let count = candidateWidths.length; count >= 1; count -= 1) {
    const widths = [
      ...candidateWidths.slice(0, count),
      overflowWidth(totalCount - count),
    ];
    if (rowsFor(widths) <= maxRows) return count;
  }
  return 1;
}
