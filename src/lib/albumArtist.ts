/**
 * 앨범 아티스트 표기 규칙.
 *
 * VocaDB artistString은 요약 문자열이라 컴필레이션 앨범에서는
 * 'Various artists'로 뭉개진다. 그 경우에만 서클명, 없으면
 * 참여 프로듀서 목록으로 대체한다.
 */

export interface AlbumArtistEntry {
  name?: string;
  categories?: string;
  isSupport?: boolean;
  artist?: { name?: string } | null;
}

function entryName(entry: AlbumArtistEntry): string {
  return (entry.name ?? entry.artist?.name ?? '').trim();
}

function hasCategory(entry: AlbumArtistEntry, category: string): boolean {
  return (entry.categories ?? '')
    .split(',')
    .map((value) => value.trim())
    .includes(category);
}

/** 서포트(게스트)를 제외한 참여 프로듀서 이름 목록. */
export function albumProducers(
  artists: AlbumArtistEntry[] | undefined,
): string[] {
  if (!Array.isArray(artists)) return [];
  const names: string[] = [];
  for (const entry of artists) {
    if (entry.isSupport || !hasCategory(entry, 'Producer')) continue;
    const name = entryName(entry);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** 서클 이름 목록. */
export function albumCircles(
  artists: AlbumArtistEntry[] | undefined,
): string[] {
  if (!Array.isArray(artists)) return [];
  const names: string[] = [];
  for (const entry of artists) {
    if (entry.isSupport || !hasCategory(entry, 'Circle')) continue;
    const name = entryName(entry);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** 프로듀서 목록을 최대 3명까지 나열하고 나머지는 '외 N명'으로 줄인다. */
export function formatProducerLine(producers: string[]): string {
  if (producers.length === 0) return '';
  const shown = producers.slice(0, 3).join(' · ');
  const rest = producers.length - 3;
  return rest > 0 ? `${shown} 외 ${rest}명` : shown;
}

/**
 * 표시용 아티스트를 정한다.
 * 저장된 수정본 → artistString → 'Various artists'면 서클명
 * (앨범명에 들어간 서클 우선) → 프로듀서 나열 순.
 */
export function resolveAlbumArtist(options: {
  stored?: string | null;
  artistString?: string | null;
  artists?: AlbumArtistEntry[];
  albumName?: string;
}): string {
  const stored = options.stored?.trim();
  // 폼에서 그대로 저장된 'Various artists'는 수정본으로 보지 않는다.
  if (stored && stored !== 'Various artists') return stored;

  const artistString = options.artistString?.trim() ?? '';
  if (artistString && artistString !== 'Various artists') {
    return artistString;
  }

  const circles = albumCircles(options.artists);
  if (circles.length > 0) {
    const albumName = options.albumName ?? '';
    return (
      circles.find((circle) =>
        albumName.toLowerCase().includes(circle.toLowerCase()),
      ) ?? circles[0]
    );
  }

  const producers = albumProducers(options.artists);
  if (producers.length > 0) return formatProducerLine(producers);

  return artistString;
}
