/** 명곡 랭킹 기간(연도·상반기/하반기) 순수 헬퍼. 테스트에서 직접 import한다. */

export interface ClassicPeriod {
  year: number;
  /** 1: 상반기, 2: 하반기 */
  half: 1 | 2;
}

export const CLASSIC_YEAR_MIN = 2007;
export const CLASSIC_YEAR_MAX = 2100;
export const CLASSIC_RANK_MAX = 50;

export function isValidClassicYear(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= CLASSIC_YEAR_MIN &&
    value <= CLASSIC_YEAR_MAX
  );
}

export function isValidClassicHalf(value: unknown): value is 1 | 2 {
  return value === 1 || value === 2;
}

export function isValidClassicRank(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= CLASSIC_RANK_MAX
  );
}

export function classicPeriodLabel(period: ClassicPeriod): string {
  return `${period.year}년 ${period.half === 1 ? "상반기" : "하반기"}`;
}

export function classicPeriodKey(period: ClassicPeriod): string {
  return `${period.year}-${period.half}`;
}

/** "2026-1" 형태의 기간 키를 파싱한다. 올바르지 않으면 null. */
export function parseClassicPeriodKey(
  value: string | null | undefined,
): ClassicPeriod | null {
  if (!value) return null;
  const match = /^(\d{4})-([12])$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const half = Number(match[2]) as 1 | 2;
  if (!isValidClassicYear(year)) return null;
  return { year, half };
}

/** 최신 기간이 먼저 오도록 정렬한다 (연도 내림차순, 하반기 먼저). */
export function compareClassicPeriodsDesc(
  a: ClassicPeriod,
  b: ClassicPeriod,
): number {
  return b.year - a.year || b.half - a.half;
}

export function sameClassicPeriod(
  a: ClassicPeriod | null | undefined,
  b: ClassicPeriod | null | undefined,
): boolean {
  return !!a && !!b && a.year === b.year && a.half === b.half;
}
