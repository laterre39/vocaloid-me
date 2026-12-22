/**
 * 공개 API용 인메모리 레이트리밋.
 *
 * 한계: 서버리스 인스턴스마다 카운터가 따로 있어 전체 트래픽 기준의
 * 정확한 제한은 아니다 (인스턴스가 늘면 허용량도 그만큼 늘어난다).
 * 그래도 단일 인스턴스로 몰리는 폭주·스크립트 남용을 늦추는 1차 방어로는
 * 유효하다. 정확한 제한이 필요해지면 Upstash/Vercel KV 같은 공유
 * 스토리지 기반으로 교체해야 한다.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
// 메모리 상한. 초과하면 만료 버킷을 청소하고, 그래도 많으면
// 새 키는 추적하지 않고 통과시킨다 (제한보다 가용성 우선).
const MAX_BUCKETS = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  /** 제한에 걸렸을 때 재시도까지 남은 초 (Retry-After 헤더용). */
  retryAfterSeconds: number;
}

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** 프록시(Vercel)가 붙이는 헤더에서 클라이언트 IP를 읽는다. */
function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  const first = forwardedFor?.split(',')[0]?.trim();
  if (first) return first;
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * 고정 윈도우 카운터. scope별로 IP당 limit회/windowMs를 허용한다.
 */
export function checkRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const key = `${scope}:${getClientIp(request)}`;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      pruneExpired(now);
      if (buckets.size >= MAX_BUCKETS && !buckets.has(key)) {
        return { allowed: true, retryAfterSeconds: 0 };
      }
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}
