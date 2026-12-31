/**
 * 빈 결과 캐시 방지용 신호.
 *
 * unstable_cache 안에서 이 에러를 throw하면 빈 목록·null 같은 빈 결과가
 * 캐시에 저장되지 않는다. 기존 캐시가 있으면 재검증 실패로 취급돼
 * 이전 데이터가 유지되고, 캐시가 없으면 호출부가 빈 데이터로 표시한다.
 * 정상적으로 0건인 경우도 마찬가지다: SQL 직접 입력 등으로 데이터가
 * 생겼을 때 빈 캐시에 가려지지 않게 하기 위해서다.
 * (뉴스 점검 중처럼 의도된 빈 결과만 예외로 둔다.)
 */
export class EmptyCacheResultError extends Error {
  constructor(label: string) {
    super(`empty result (not cached): ${label}`);
    this.name = "EmptyCacheResultError";
  }
}

export function isEmptyCacheResultError(
  error: unknown,
): error is EmptyCacheResultError {
  return (
    error instanceof EmptyCacheResultError ||
    (error instanceof Error && error.name === "EmptyCacheResultError")
  );
}

/** 목록이 비어 있으면 캐시 저장 대신 throw한다. */
export function assertNonEmpty<T>(items: T[], label: string): T[] {
  if (items.length === 0) throw new EmptyCacheResultError(label);
  return items;
}
