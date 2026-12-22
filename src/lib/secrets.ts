import { createHash, timingSafeEqual } from 'crypto';

/**
 * 시크릿 상수 시간 비교.
 * 양쪽을 SHA-256으로 해시해 길이를 맞춘 뒤 timingSafeEqual로 비교하므로
 * 길이 차이로 인한 조기 반환 타이밍 차이도 남지 않는다.
 */
function timingSafeStringEqual(provided: string, expected: string): boolean {
  const providedHash = createHash('sha256').update(provided).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}

/** Authorization: Bearer 헤더가 기대 시크릿과 일치하는지 확인한다. */
export function isAuthorizedBearer(
  request: Request,
  expectedSecret: string | undefined,
): boolean {
  if (!expectedSecret) return false;
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return false;
  return timingSafeStringEqual(
    authorization.slice('Bearer '.length),
    expectedSecret,
  );
}
