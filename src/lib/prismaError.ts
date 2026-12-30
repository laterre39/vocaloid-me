/**
 * Prisma 컬럼 없음 오류인지 판정한다.
 *
 * 마이그레이션 SQL 실행 전 폴백은 이 경우에만 허용해야 한다.
 * 연결 타임아웃 같은 일시 장애까지 폴백으로 받으면, 열화된 결과가
 * 정상 결과로 캐시에 저장돼 장애가 끝난 뒤에도 계속 표시된다.
 */
export function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (code === "P2022") return true;
  const message =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown }).message === "string"
        ? ((error as { message: string }).message)
        : "";
  return /column .* does not exist|does not exist in the current database/i.test(
    message,
  );
}

/** Prisma 테이블 없음 오류인지 판정한다 (마이그레이션 SQL 실행 전). */
export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (code === "P2021") return true;
  const message =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown }).message === "string"
        ? ((error as { message: string }).message)
        : "";
  return /table .* does not exist|does not exist in the current database/i.test(
    message,
  );
}
