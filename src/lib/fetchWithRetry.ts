/**
 * 외부 API(VocaDB 등) 조회 재시도 공통 로직.
 * 예전에는 랭킹·앨범·클라이언트 랭킹 조회가 각자 백오프 루프를 복제해
 * 재시도 조건·간격이 서로 갈라져 있었다. 일시 오류(403/429/5xx·네트워크)만
 * 재시도하고, 그 외 4xx는 바로 반환/실패로 처리하는 규칙을 여기서 통일한다.
 */

export interface RetryOptions {
  /** 재시도 전 대기 간격(ms). 길이가 곧 최대 재시도 횟수다. */
  delaysMs?: number[];
  /** 응답을 보고 재시도할지 결정한다. 기본값은 403/429/5xx. */
  shouldRetryResponse?: (response: Response) => boolean;
}

export const isTransientStatus = (status: number): boolean =>
  status === 403 || status === 429 || status >= 500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fetch를 일시 오류에 한해 재시도한다.
 * - 재시도 대상 응답이면 마지막 응답을 그대로 반환한다 (호출부가 상태 처리).
 * - 네트워크 오류가 끝까지 이어지면 마지막 오류를 throw한다.
 * - makeInit으로 시도마다 init을 바꿀 수 있다 (예: 첫 시도만 캐시 사용).
 */
export async function fetchWithRetry(
  url: string,
  makeInit: (attempt: number) => RequestInit,
  options: RetryOptions = {},
): Promise<Response> {
  const delays = options.delaysMs ?? [800];
  const shouldRetry =
    options.shouldRetryResponse ?? ((res: Response) => isTransientStatus(res.status));
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    if (attempt > 0) await sleep(delays[attempt - 1]);
    try {
      const response = await fetch(url, makeInit(attempt));
      if (attempt < delays.length && shouldRetry(response)) {
        // 본문을 소비하지 않은 채 버리면 연결이 정리되지 않을 수 있어 취소한다.
        await response.body?.cancel().catch(() => undefined);
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error(`fetch failed: ${url}`);
}

/** 임의의 비동기 작업을 간격을 늘리며 재시도한다 (클라이언트 조회 등). */
export async function withRetry<T>(
  task: () => Promise<T>,
  delaysMs: number[] = [600, 1500],
  shouldRetry: (error: unknown) => boolean = () => true,
): Promise<T> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= delaysMs.length; attempt += 1) {
    if (attempt > 0) await sleep(delaysMs[attempt - 1]);
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (!shouldRetry(error)) throw error;
    }
  }
  throw lastError;
}
