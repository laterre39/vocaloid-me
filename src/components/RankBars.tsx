/**
 * 메인 랭킹 1·2·3위 표시 (C안 에디토리얼 아웃라인 숫자).
 * 큰 외곽선 숫자가 카드 좌상단에서 썸네일 뒤/옆에 겹치고,
 * 썸네일은 숫자만큼 오른쪽으로 밀려 아래쪽 경계가 다른 카드와 맞는다.
 * 아래쪽 평면 순위 숫자는 그리지 않는다 (순위 변동 표시 위치는 그대로).
 *
 * 색상: 1위 미쿠 민트, 2위 핑크 전광판 색, 3위 앰버.
 * 라이트/다크 대비를 위해 globals.css의 --rank-* 토큰을 쓴다.
 */

// Tailwind가 클래스를 수집할 수 있게 전체 클래스명을 그대로 적는다.
const OUTLINE_CLASS: Record<number, string> = {
  1: '[-webkit-text-stroke:2px_var(--rank-1)]',
  2: '[-webkit-text-stroke:2px_var(--rank-2)]',
  3: '[-webkit-text-stroke:2px_var(--rank-3)]',
};

/**
 * 썸네일 좌상단에 겹치는 아웃라인 순위 숫자.
 * 부모가 relative여야 하고, 썸네일은 오른쪽으로 밀어 배치한다.
 * 숫자는 장식이라 aria-hidden, 순위는 sr-only 텍스트로 제공한다.
 */
export function TopRankOutline({ rank }: { rank: 1 | 2 | 3 }) {
  return (
    <>
      <span className="sr-only">{rank}위</span>
      <span
        aria-hidden
        className={`pointer-events-none absolute left-0 top-0 z-10 select-none text-[46px] font-black leading-[0.9] text-transparent sm:text-[56px] ${OUTLINE_CLASS[rank]}`}
      >
        {rank}
      </span>
    </>
  );
}
