import React from 'react';
import { Cake } from 'lucide-react';

export interface VocaloidBirthday {
  name: string;
  month: number;
  day: number;
  year: number;
  color: string;
  dDayText: string;
  isHighlight: boolean;
  sortKey: number;
  anniversary: number;
}

export const BirthdayListItem = ({
  vocaloid,
}: {
  vocaloid: VocaloidBirthday;
}) => (
  <li
    className={`grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-2.5 text-sm ${
      vocaloid.isHighlight
        ? '-mx-2.5 my-1 rounded-xl border bg-miku-pink-frost px-2.5 py-2 dark:bg-miku-pink/10'
        : 'border-b border-[var(--line)] py-2 last:border-b-0'
    }`}
    style={
      vocaloid.isHighlight ? { borderColor: vocaloid.color } : undefined
    }
  >
    <>
      <span
        className={`text-[13px] tabular-nums ${
          vocaloid.isHighlight
            ? 'font-bold text-miku-pink-deep dark:text-miku-pink'
            : 'text-neutral-500 dark:text-neutral-400'
        }`}
      >
        {String(vocaloid.month).padStart(2, '0')}.
        {String(vocaloid.day).padStart(2, '0')}
      </span>
      <span className="flex min-w-0 items-center gap-2 font-semibold leading-snug text-[var(--ink-strong)]">
        <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full ring-[1.5px] ring-black/15 dark:ring-white/50" style={{ backgroundColor: vocaloid.color }} />
        <span className="min-w-0 [overflow-wrap:anywhere]">{vocaloid.name}</span>
      </span>
    </>
    {vocaloid.isHighlight ? (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-xs font-extrabold tabular-nums text-miku-pink-deep ring-1 ring-inset ring-miku-pink/50 dark:bg-miku-pink/15 dark:text-miku-pink">
        <Cake className="h-3.5 w-3.5" aria-hidden />
        {vocaloid.anniversary}주년
      </span>
    ) : (
      <span
        className={`shrink-0 text-xs font-bold tabular-nums ${
          vocaloid.sortKey <= 7
            ? 'text-miku-600 dark:text-miku-400'
            : 'text-[var(--muted-strong)]'
        }`}
      >
        {vocaloid.dDayText}
      </span>
    )}
  </li>
);
