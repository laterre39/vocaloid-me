/**
 * 메인 랭킹 1·2·3위 표시 (피아노롤 노트 막대).
 * 숫자 대신 세로 막대 3개의 높이 패턴으로 순위를 표현한다.
 * 1위 높음·중간·낮음, 2위 중간·높음·낮음, 3위 낮음·중간·높음.
 * 1위만 미쿠 민트, 2·3위는 중립 회색이며 투명도는 왼쪽부터 단계로 낮아진다.
 */
const BAR_HEIGHTS: Record<number, [number, number, number]> = {
  1: [20, 13, 8],
  2: [13, 20, 8],
  3: [8, 13, 20],
};

// Tailwind가 클래스를 수집할 수 있게 전체 클래스명을 그대로 적는다.
const BAR_COLORS = {
  mint: ['bg-miku-400', 'bg-miku-400/55', 'bg-miku-400/30'],
  gray: [
    'bg-neutral-500 dark:bg-neutral-400',
    'bg-neutral-500/55 dark:bg-neutral-400/55',
    'bg-neutral-500/30 dark:bg-neutral-400/30',
  ],
} as const;

export function RankBars({
  rank,
  className = '',
}: {
  rank: 1 | 2 | 3;
  /** 순위 숫자 줄과 높이를 맞추기 위한 컨테이너 클래스 */
  className?: string;
}) {
  const colors = rank === 1 ? BAR_COLORS.mint : BAR_COLORS.gray;

  return (
    <span
      role="img"
      aria-label={`${rank}위`}
      className={`flex items-center gap-[2px] ${className}`}
    >
      {BAR_HEIGHTS[rank].map((height, index) => (
        <span
          key={index}
          aria-hidden
          className={`w-[5px] rounded-[2px] ${colors[index]}`}
          style={{ height }}
        />
      ))}
    </span>
  );
}
