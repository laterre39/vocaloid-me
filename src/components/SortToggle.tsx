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

/** 목록 정렬 세그먼트 토글 (최신순 기본 / 오래된순). */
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
      className="inline-flex shrink-0 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--panel-soft)] p-1"
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`min-h-9 rounded-full px-3.5 text-[13px] font-extrabold whitespace-nowrap transition-colors sm:px-4 ${
              selected
                ? 'bg-[var(--ink)] text-[var(--bg)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
