/**
 * 메인 랭킹 1·2·3위 표시 (A안).
 * 순위 숫자는 썸네일 아래 큰 평면 숫자에 오프셋 그림자를 주고,
 * 피아노롤 노트 막대는 썸네일 좌측 상단 배지로 올린다.
 * 막대 높이 패턴: 1위 높음·중간·낮음, 2위 중간·높음·낮음, 3위 낮음·중간·높음.
 *
 * 색상: 1위 미쿠 민트, 2위 핑크 전광판 색, 3위 앰버.
 * 숫자 색은 라이트/다크 대비를 위해 globals.css의 --rank-* 토큰을 쓰고,
 * 배지 막대는 썸네일 위 어두운 반투명 배경이라 모드와 무관하게 밝은 색을 쓴다.
 */
const BAR_HEIGHTS: Record<number, [number, number, number]> = {
  1: [20, 13, 8],
  2: [13, 20, 8],
  3: [8, 13, 20],
};

// Tailwind가 클래스를 수집할 수 있게 전체 클래스명을 그대로 적는다.
const BAR_COLORS: Record<number, [string, string, string]> = {
  1: ['bg-miku-400', 'bg-miku-400/60', 'bg-miku-400/35'],
  2: ['bg-miku-pink', 'bg-miku-pink/60', 'bg-miku-pink/35'],
  3: ['bg-amber-400', 'bg-amber-400/60', 'bg-amber-400/35'],
};

/** 1·2·3위 숫자 색 + 오프셋 그림자 클래스 */
export const TOP_RANK_NUMBER_CLASS: Record<number, string> = {
  1: 'text-[var(--rank-1)] [text-shadow:2px_2px_0_var(--rank-1-shadow)]',
  2: 'text-[var(--rank-2)] [text-shadow:2px_2px_0_var(--rank-2-shadow)]',
  3: 'text-[var(--rank-3)] [text-shadow:2px_2px_0_var(--rank-3-shadow)]',
};

/** 썸네일 좌측 상단 피아노롤 배지. 부모가 relative여야 한다. */
export function TopRankBadge({ rank }: { rank: 1 | 2 | 3 }) {
  return (
    <span
      role="img"
      aria-label={`${rank}위`}
      className="absolute left-2 top-2 z-10 flex items-end gap-[2px] rounded-[7px] bg-black/35 px-1.5 py-[5px] backdrop-blur-[2px]"
    >
      {BAR_HEIGHTS[rank].map((height, index) => (
        <span
          key={index}
          aria-hidden
          className={`w-[5px] rounded-[2px] ${BAR_COLORS[rank][index]}`}
          style={{ height }}
        />
      ))}
    </span>
  );
}
