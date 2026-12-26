/**
 * 앨범 페이지 앵커 ID.
 * VocaDB 앨범은 기존 #album-{vocadbId}를 유지하고, 직접 등록 앨범은
 * 내부 id에 접두사를 붙여 VocaDB ID와 겹치지 않게 한다.
 */
export function albumAnchorId(id: number, vocadbId: number | null): string {
  return vocadbId != null ? `album-${vocadbId}` : `album-manual-${id}`;
}
