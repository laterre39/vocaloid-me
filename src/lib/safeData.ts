/**
 * 서비스 조회 실패 격리.
 * DB 장애 시 섹션 하나가 실패해도 레이아웃·홈 전체가 에러 페이지로
 * 떨어지지 않도록, 실패한 조회만 빈 데이터(폴백)로 대체한다.
 * 실패 사실은 로그에 남긴다.
 * 조회가 15초를 넘기면 타임아웃으로 보고 폴백한다 (느린 조회 하나가
 * 페이지 전체 렌더를 붙잡지 않게). 원래 조회는 뒤에서 계속 진행되며
 * 결과는 버려진다.
 */
import { isEmptyCacheResultError } from './emptyCacheResult';

const FALLBACK_TIMEOUT_MS = 15_000;

export async function withFallback<T>(
  label: string,
  promise: Promise<T>,
  fallback: T,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                `${label} 조회가 ${FALLBACK_TIMEOUT_MS / 1000}초를 초과했습니다`,
              ),
            ),
          FALLBACK_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    // 빈 결과(캐시 방지 throw)는 장애가 아니므로 로그를 남기지 않는다.
    if (!isEmptyCacheResultError(error)) {
      console.error(`${label} 조회 실패 (빈 데이터로 대체):`, error);
    }
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
