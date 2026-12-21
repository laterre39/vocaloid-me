/** API 입력 검증 헬퍼. 기존 정상 입력은 통과시키고 형식 오류만 400으로 거른다. */

export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidDateValue(value: unknown): boolean {
  if (typeof value !== 'string' && !(value instanceof Date)) return false;
  return !Number.isNaN(new Date(value).getTime());
}

/** YouTube 영상 ID는 영숫자·하이픈·언더스코어 11자. */
export function isYouTubeVideoId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{11}$/.test(value);
}

export function isEmail(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
}

/** 다중 삭제 ids 원소 타입 검증. 정수 PK와 문자열 PK(cuid) 모두 지원. */
export function isValidIds(ids: unknown, kind: 'int'): ids is number[];
export function isValidIds(ids: unknown, kind: 'string'): ids is string[];
export function isValidIds(
  ids: unknown,
  kind: 'int' | 'string',
): ids is (number | string)[] {
  if (!Array.isArray(ids) || ids.length === 0) return false;
  return ids.every((id) =>
    kind === 'int'
      ? typeof id === 'number' && Number.isInteger(id) && id > 0
      : typeof id === 'string' && id.length > 0,
  );
}

/**
 * YouTube 플레이리스트 ID 정규화.
 * 전체 URL(https://www.youtube.com/playlist?list=PL...&si=...)이나
 * "PL...&si=..."처럼 쿼리 꼬리가 붙은 값을 붙여넣어도 ID만 뽑는다.
 * 정규화할 수 없으면 null.
 */
export function normalizeYouTubePlaylistId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let candidate = value.trim();
  if (!candidate) return null;
  const url = parseYouTubeUrl(candidate);
  if (url) {
    candidate = url.searchParams.get('list') ?? '';
  } else {
    // URL이 아니면 ID 뒤에 붙은 쿼리 꼬리(&si=..., ?...)를 잘라낸다.
    candidate = candidate.split(/[&?#\s]/)[0];
  }
  return /^[A-Za-z0-9_-]{10,}$/.test(candidate) ? candidate : null;
}

/**
 * 프로토콜 없는 주소(youtube.com/watch?v=..., youtu.be/...)도 URL로 읽는다.
 * 유튜브 도메인이 아니면 null.
 */
function parseYouTubeUrl(value: string): URL | null {
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
    ? value
    : `https://${value}`;
  try {
    const url = new URL(withProtocol);
    const host = url.hostname.toLowerCase();
    const isYouTube =
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube-nocookie.com');
    return isYouTube ? url : null;
  } catch {
    return null;
  }
}

/**
 * YouTube 영상 ID 정규화.
 * 전체 URL(watch?v=, youtu.be/, music.youtube.com, shorts/, live/, embed/)이나
 * 쿼리 꼬리가 붙은 값을 붙여넣어도 11자 ID만 뽑는다.
 * 정규화할 수 없으면 null.
 */
export function normalizeYouTubeVideoId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const candidate = value.trim();
  if (!candidate) return null;
  // isYouTubeVideoId 타입 가드를 쓰면 string인 candidate가 never로 좁혀진다.
  if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) return candidate;

  const url = parseYouTubeUrl(candidate);
  if (url) {
    const fromQuery = url.searchParams.get('v');
    if (isYouTubeVideoId(fromQuery)) return fromQuery;
    const segments = url.pathname.split('/').filter(Boolean);
    const pathId =
      url.hostname.toLowerCase() === 'youtu.be'
        ? segments[0]
        : ['shorts', 'live', 'embed', 'v'].includes(segments[0] ?? '')
          ? segments[1]
          : undefined;
    return isYouTubeVideoId(pathId) ? pathId : null;
  }

  // URL이 아니면 ID 뒤에 붙은 쿼리 꼬리(&si=..., ?...)를 잘라낸다.
  const head = candidate.split(/[&?#\s]/)[0];
  return isYouTubeVideoId(head) ? head : null;
}
