'use client';

export type ListSort = 'new' | 'old';

export function parseSortParam(value: string | null): ListSort {
  return value === 'old' ? 'old' : 'new';
}

/** 섹션 제목 옆에 붙는 목록 총 개수. 정적 메타데이터라 배경 없이 텍스트로만 표시한다. */
export function ListCountText({
  count,
  unit,
}: {
  count: number;
  unit: string;
}) {
  return (
    <span className="shrink-0 text-[13px] leading-none font-medium tracking-normal whitespace-nowrap text-[var(--muted)]">
      {'총 '}
      <span className="font-semibold text-[var(--ink)] tabular-nums">
        {count}
        {unit}
      </span>
    </span>
  );
}

/** 목록 정렬 텍스트 토글 (최신순 기본 / 오래된순). */
export function SortToggle({
  value,
  onChange,
  ariaLabel,
}: {
  value: ListSort;
  onChange: (sort: ListSort) => void;
  ariaLabel: string;
}) {
  const options: { value: ListSort; label: string }[] = [
    { value: 'new', label: '최신순' },
    { value: 'old', label: '오래된순' },
  ];
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex shrink-0 items-center"
    >
      {options.map((option, index) => {
        const selected = value === option.value;
        return (
          <span key={option.value} className="flex items-center">
            {index > 0 && (
              <span aria-hidden className="mx-1 h-3 w-px bg-[var(--line)]" />
            )}
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`min-h-11 rounded-md px-2 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miku-400 ${
                selected
                  ? 'font-extrabold text-[var(--ink)]'
                  : 'font-semibold text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {option.label}
            </button>
          </span>
        );
      })}
    </div>
  );
}
