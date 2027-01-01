'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { isFamousAlbumLink, visibleAlbumLinkCount } from '@/lib/albumLinks';
import type { AlbumLink } from '@/services/albumService';

const MAX_COLLAPSED_ROWS = 2;
// 측정 전 첫 렌더에서만 쓰는 기본값. 실제 개수는 너비를 재서 바로 맞춘다.
const INITIAL_VISIBLE_COUNT = 4;

function measureTextWidth(
  context: CanvasRenderingContext2D,
  text: string,
): number {
  return context.measureText(text).width;
}

/**
 * 앨범 플랫폼 버튼.
 *
 * 접힌 상태에서는 유튜브·스포티파이·아이튠즈 같은 유명 플랫폼만
 * 보여주고, 나머지는 너비가 남아도 더보기 버튼 뒤로 숨긴다. 유명
 * 플랫폼만으로 2줄을 넘으면 초과분도 더보기 뒤로 넘어가며, 더보기
 * 버튼 자체도 2줄 안에 들어가는 개수만 남긴다.
 * 유명 플랫폼이 하나도 없으면 더보기만 남지 않게 전체를 후보로 둔다.
 */
export function AlbumLinkButtons({
  albumName,
  links,
}: {
  albumName: string;
  links: AlbumLink[];
}) {
  const candidateLinks = useMemo(() => {
    const famousLinks = links.filter(isFamousAlbumLink);
    return famousLinks.length > 0 ? famousLinks : links;
  }, [links]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(() =>
    Math.min(INITIAL_VISIBLE_COUNT, candidateLinks.length),
  );

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const containerWidth = container.clientWidth;
      if (containerWidth <= 0) return;

      const styles = window.getComputedStyle(container);
      const gap = Number.parseFloat(styles.columnGap) || 0;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) return;
      // 버튼 글씨는 13px bold. 실제 폰트 패밀리를 그대로 써서 너비를 잰다.
      context.font = `700 13px ${styles.fontFamily}`;

      const isWide = window.matchMedia('(min-width: 640px)').matches;
      const horizontalPadding = isWide ? 24 : 20;
      // 테두리 1.5px 양쪽 + 측정 오차 여유 2px.
      const chrome = horizontalPadding + 3 + 2;
      const linkWidths = candidateLinks.map(
        (link) =>
          Math.ceil(measureTextWidth(context, link.description)) +
          chrome +
          13 + // ExternalLink 아이콘
          6, // 아이콘과 글씨 사이 gap-1.5
      );
      const overflowWidth = (hiddenCount: number) =>
        Math.ceil(
          measureTextWidth(context, `+${hiddenCount}개 더 보기`),
        ) + chrome;

      setVisibleCount(
        visibleAlbumLinkCount(
          linkWidths,
          links.length,
          containerWidth,
          gap,
          MAX_COLLAPSED_ROWS,
          overflowWidth,
        ),
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    // 웹폰트가 늦게 적용되면 글씨 너비가 달라져 다시 잰다.
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [candidateLinks, links.length]);

  if (links.length === 0) return null;

  const effectiveVisibleCount = Math.min(visibleCount, candidateLinks.length);
  const hiddenCount = links.length - effectiveVisibleCount;
  const visibleLinks = expanded
    ? links
    : candidateLinks.slice(0, effectiveVisibleCount);

  return (
    <div
      ref={containerRef}
      className={`mt-3.5 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2 ${
        expanded ? '' : 'max-h-[94px] overflow-hidden sm:max-h-24'
      }`}
    >
      {visibleLinks.map((link, index) => (
        <a
          key={`${link.description}-${link.url}-${index}`}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${albumName} ${link.description} (새 창)`}
          className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] px-2.5 text-[13px] font-bold text-[var(--ink)] transition-colors hover:border-miku-400 hover:text-[var(--accent)] sm:px-3"
        >
          <span className="truncate">{link.description}</span>
          <ExternalLink size={13} aria-hidden className="shrink-0" />
        </a>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-dashed border-[var(--line)] px-2.5 text-[13px] font-bold text-[var(--muted)] transition-colors hover:border-miku-400 hover:text-[var(--accent)] sm:px-3"
        >
          {expanded ? '접기' : `+${hiddenCount}개 더 보기`}
        </button>
      )}
    </div>
  );
}
