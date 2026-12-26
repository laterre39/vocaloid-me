/**
 * 메인 랭킹 1·2·3위 숫자 색 (미쿠 컬러셋).
 * 1위 머리카락 민트, 2위 핑크 전광판 색, 3위 의상 차콜.
 * 라이트/다크 대비를 위해 globals.css의 --rank-* 토큰을 쓴다.
 * (3위 차콜은 다크에서 밝은 그레이로 바뀐다.)
 */

// Tailwind가 클래스를 수집할 수 있게 전체 클래스명을 그대로 적는다.
export const TOP_RANK_TEXT_CLASS: Record<number, string> = {
  1: 'text-[var(--rank-1)]',
  2: 'text-[var(--rank-2)]',
  3: 'text-[var(--rank-3)]',
};
