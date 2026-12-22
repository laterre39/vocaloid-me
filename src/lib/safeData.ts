/**
 * 서비스 조회 실패 격리.
 * DB 장애 시 섹션 하나가 실패해도 레이아웃·홈 전체가 에러 페이지로
 * 떨어지지 않도록, 실패한 조회만 빈 데이터(폴백)로 대체한다.
 * 실패 사실은 로그에 남긴다.
 */
export async function withFallback<T>(
  label: string,
  promise: Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    console.error(`${label} 조회 실패 (빈 데이터로 대체):`, error);
    return fallback;
  }
}
