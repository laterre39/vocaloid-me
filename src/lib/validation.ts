/** API 입력 검증 헬퍼. 기존 정상 입력은 통과시키고 형식 오류만 400으로 거른다. */

/** 저장 문자열 길이 상한. 정상 입력보다 넉넉하게 잡아 남용·비정상 페이로드만 거른다. */
export const TEXT_LIMITS = {
  name: 200,
  title: 200,
  description: 2000,
  comment: 2000,
  creator: 200,
  memo: 500,
  buttonLabel: 50,
  url: 2048,
  email: 254,
} as const;

/** 한 번의 다중 삭제·순서 변경에서 받을 수 있는 최대 항목 수. */
const MAX_IDS_PER_REQUEST = 500;

export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > TEXT_LIMITS.url) return false;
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
function isYouTubeVideoId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{11}$/.test(value);
}

export function isEmail(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length <= TEXT_LIMITS.email &&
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
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_IDS_PER_REQUEST) return false;
  return ids.every((id) =>
    kind === 'int'
      ? typeof id === 'number' && Number.isInteger(id) && id > 0
      : typeof id === 'string' && id.length > 0 && id.length <= 128,
  );
}

/**
 * YouTube 플레이리스트 ID 정규화.
 * 전체 URL(https://www.youtube.com/playlist?list=PL...&si=...)이나
 * "PL...&si=..."처럼 쿼리 꼬리가 붙은 값을 붙여넣어도 ID만 뽑는다.
 * 정규화할 수 없으면 null.
 */
export function normalizeYouTubePlaylistId(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > TEXT_LIMITS.url) return null;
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
  if (typeof value !== 'string' || value.length > TEXT_LIMITS.url) return null;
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

/** 길이가 상한 이내인 문자열인지 (빈 문자열 허용). */
function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength;
}

/** 선택 입력: 없거나(null/undefined) 상한 이내 문자열이면 통과. */
export function isOptionalBoundedString(
  value: unknown,
  maxLength: number,
): value is string | null | undefined {
  return value === undefined || value === null || isBoundedString(value, maxLength);
}

/** 필수 입력: 공백만 있는 값을 제외하고 상한 이내 문자열이면 통과. */
export function isRequiredBoundedString(
  value: unknown,
  maxLength: number,
): value is string {
  return isBoundedString(value, maxLength) && value.trim().length > 0;
}

/**
 * 경로 파라미터 ID 파싱. 양의 정수만 허용하고 그 외(NaN·소수·음수·지수 표기)는
 * null을 돌려 호출부가 400으로 응답하게 한다.
 */
export function parseIntId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : null;
}

/** 순서 일괄 변경 items 검증: 양의 정수 ID(중복 없음) + 정수 order, 개수 상한. */
export function isValidOrderItems(
  items: unknown,
): items is Array<{ id: number; order: number }> {
  if (!Array.isArray(items) || items.length > MAX_IDS_PER_REQUEST) return false;
  const seen = new Set<number>();
  return items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const { id, order } = item as { id?: unknown; order?: unknown };
    if (
      typeof id !== 'number' ||
      !Number.isInteger(id) ||
      id <= 0 ||
      typeof order !== 'number' ||
      !Number.isInteger(order) ||
      Math.abs(order) > 100_000 ||
      seen.has(id)
    ) {
      return false;
    }
    seen.add(id);
    return true;
  });
}

/** 생일 대표 색상: #RGB / #RRGGBB / #RRGGBBAA hex만 허용한다. */
export function isHexColor(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value.trim())
  );
}

/**
 * 내부 경로 또는 https URL만 허용한다 (홍보 팝업 링크 등).
 * `//evil.com` 같은 프로토콜 상대 URL과 역슬래시 우회(`/\\evil.com`)를 차단한다.
 */
export function isSafeLinkUrl(value: unknown): value is string {
  if (!isBoundedString(value, TEXT_LIMITS.url)) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\');
  }
  return isHttpsUrl(trimmed);
}

/**
 * 로그인 후 이동 경로 정제. 내부 경로만 허용하고 그 외(외부 URL,
 * 프로토콜 상대 URL, 역슬래시 우회)는 기본 경로로 되돌린다.
 */
export function sanitizeCallbackUrl(value: unknown, fallback = '/admin'): string {
  if (!isBoundedString(value, TEXT_LIMITS.url)) return fallback;
  const trimmed = value.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\u0000-\u0020\u007f]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Prisma 오류를 HTTP 상태로 매핑한다.
 * 없는 행(P2025)=404, unique 중복(P2002)=409,
 * 값 길이·FK·필수값 등 입력 문제(P2000/P2003/P2011)=400.
 * 그 외(연결 장애 등)는 null로 호출부의 500 처리에 맡긴다.
 */
export function prismaErrorStatus(error: unknown): 400 | 404 | 409 | null {
  if (!error || typeof error !== 'object') return null;
  const code = (error as { code?: unknown }).code;
  if (code === 'P2025') return 404;
  if (code === 'P2002') return 409;
  if (code === 'P2000' || code === 'P2003' || code === 'P2011') return 400;
  return null;
}

/** prismaErrorStatus에 대응하는 기본 안내 문구. */
export function prismaErrorMessage(status: 400 | 404 | 409): string {
  if (status === 404) return '항목을 찾을 수 없습니다.';
  if (status === 409) return '이미 등록된 항목입니다.';
  return '입력값이 올바르지 않습니다.';
}
