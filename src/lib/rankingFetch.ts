import { withRetry } from "@/lib/fetchWithRetry";

/**
 * 랭킹 API 조회. 첫 로딩 간헐 실패(VocaDB 지연 등)에 대비해
 * 최대 2회까지 백오프를 두고 재시도한다 (재시도 로직은 fetchWithRetry 공통).
 * 서버가 재시도를 포함해 VocaDB 조회에 최대 ~17초를 쓸 수 있어
 * 클라이언트 타임아웃은 25초로 둔다. 4xx(429 포함)는 재시도해도 결과가
 * 같거나 레이트리밋을 더 조이는 셈이라 바로 실패로 처리하고,
 * 5xx·네트워크·타임아웃만 재시도한다.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchRankingWithRetry(query = ""): Promise<any> {
  return withRetry(
    async () => {
      const res = await fetch(`/api/vocadb-ranking${query}`, {
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) {
        const error = new Error(`API call failed: ${res.status}`) as Error & {
          status: number;
        };
        error.status = res.status;
        throw error;
      }
      return res.json();
    },
    undefined,
    (error) => {
      const status = (error as { status?: unknown } | null)?.status;
      return !(typeof status === "number" && status >= 400 && status < 500);
    },
  );
}
