import { withRetry } from "@/lib/fetchWithRetry";

/**
 * 랭킹 API 조회. 첫 로딩 간헐 실패(VocaDB 지연 등)에 대비해
 * 최대 2회까지 백오프를 두고 재시도한다 (재시도 로직은 fetchWithRetry 공통).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchRankingWithRetry(query = ""): Promise<any> {
  return withRetry(async () => {
    const res = await fetch(`/api/vocadb-ranking${query}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`API call failed: ${res.status}`);
    return res.json();
  });
}
