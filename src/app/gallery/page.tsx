'use client';

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GalleryItem, galleryItems } from '@/data/galleryItems';
import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink, User, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { motion } from 'motion/react';
import { EASE_OUT } from '@/components/motion';
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from '@/hooks/useUrlListState';

const PAGE_SIZE = 12;

// SSR에서는 useLayoutEffect 경고가 나므로 서버에서는 useEffect로 대체한다.
const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * 갤러리 데이터는 정적 배열(galleryItems) 전체 로드 방식이다.
 * 치수가 데이터에 있어 원본을 미리 받지 않고 비율을 확보한 뒤
 * 가장 짧은 열에 배치한다. append 시 기존 항목 위치가 바뀌지 않는다.
 * (예전에는 비율을 읽으려고 원본을 프리로드해 next/image와 이중 다운로드였다.)
 */
function preloadRatios(items: GalleryItem[]): Promise<Record<number, number>> {
  return Promise.all(
    items.map(
      (item) =>
        new Promise<[number, number]>((resolve) => {
          if (item.width > 0 && item.height > 0) {
            resolve([item.id, item.width / item.height]);
            return;
          }
          const img = new window.Image();
          let settled = false;
          const settle = (ratio: number) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve([item.id, ratio]);
          };
          // 이미지 요청이 매달리면 갤러리 전체가 스켈레톤/로딩 상태에
          // 영원히 갇히므로 제한 시간을 둔다.
          const timer = window.setTimeout(() => settle(1), 8000);
          img.onload = () =>
            settle(img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1);
          img.onerror = () => settle(1);
          img.src = item.imageUrl;
        }),
    ),
  ).then((entries) => Object.fromEntries(entries));
}

function useColumnCount() {
  const [columnCount, setColumnCount] = useState(4);

  useEffect(() => {
    const update = () => {
      if (window.innerWidth < 768) setColumnCount(2);
      else if (window.innerWidth < 1024) setColumnCount(3);
      else setColumnCount(4);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return columnCount;
}

function GalleryContent() {
  // 무한 스크롤로 불러온 배치 수를 ?page=에 반영한다 (감사 16).
  const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
  const [visibleCount, setVisibleCount] = useState(
    () => parsePageParam(initialParams.get('page')) * PAGE_SIZE,
  );
  useUrlChangeEffect(onUrlChange, (params) =>
    setVisibleCount(parsePageParam(params.get('page')) * PAGE_SIZE),
  );
  const initialVisibleCountRef = useRef(visibleCount);
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [ready, setReady] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedItem, setSelectedItem] = useState<GalleryItem | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const modalContentRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const columnCount = useColumnCount();

  const total = galleryItems.length;
  const displayedItems = useMemo(
    () => galleryItems.slice(0, visibleCount),
    [visibleCount],
  );
  const hasMore = visibleCount < total;

  const selectedIndex = selectedItem
    ? galleryItems.findIndex((item) => item.id === selectedItem.id)
    : -1;
  const previousItem =
    selectedIndex >= 0
      ? galleryItems[
          (selectedIndex - 1 + galleryItems.length) % galleryItems.length
        ]
      : null;
  const nextItem =
    selectedIndex >= 0
      ? galleryItems[(selectedIndex + 1) % galleryItems.length]
      : null;

  const handleNext = useCallback(() => {
    setSelectedItem((prev) => {
      if (!prev) return null;
      const currentIndex = galleryItems.findIndex((item) => item.id === prev.id);
      return galleryItems[(currentIndex + 1) % galleryItems.length];
    });
  }, []);

  const handlePrevious = useCallback(() => {
    setSelectedItem((prev) => {
      if (!prev) return null;
      const currentIndex = galleryItems.findIndex((item) => item.id === prev.id);
      return galleryItems[(currentIndex - 1 + galleryItems.length) % galleryItems.length];
    });
  }, []);

  // 첫 배치 비율 확보 후 렌더링해 레이아웃 점프를 막는다.
  useEffect(() => {
    let cancelled = false;
    preloadRatios(galleryItems.slice(0, initialVisibleCountRef.current)).then((loaded) => {
      if (cancelled) return;
      setRatios((prev) => ({ ...prev, ...loaded }));
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const nextItems = galleryItems.slice(visibleCount, visibleCount + PAGE_SIZE);
      const loaded = await preloadRatios(nextItems);
      setRatios((prev) => ({ ...prev, ...loaded }));
      const nextCount = Math.min(visibleCount + PAGE_SIZE, total);
      setVisibleCount(nextCount);
      // 스크롤마다 히스토리를 쌓지 않게 replace로 반영한다.
      updateParams(
        { page: nextCount <= PAGE_SIZE ? null : String(Math.ceil(nextCount / PAGE_SIZE)) },
        'replace',
      );
    } finally {
      setLoadingMore(false);
      loadingRef.current = false;
    }
  }, [visibleCount, total, updateParams]);

  // 무한 스크롤 센티넬
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || !ready) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, ready, loadMore]);

  // 다이얼로그 열기/닫기
  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedItem && dialog && !dialog.open) {
      dialog.showModal();
    } else if (!selectedItem && dialog?.open) {
      dialog.close();
    }
  }, [selectedItem]);

  // 키보드 이전/다음
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!selectedItem) return;
      if (event.key === 'ArrowRight') handleNext();
      else if (event.key === 'ArrowLeft') handlePrevious();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedItem, handleNext, handlePrevious]);

  useEffect(() => {
    if (selectedItem && !wasOpenRef.current) {
      modalContentRef.current?.focus();
    }
    wasOpenRef.current = selectedItem !== null;
  }, [selectedItem]);

  // 그리드 메이슨리: DOM 순서를 데이터 순서 그대로 유지해 Tab 이동이
  // 시각적 읽기 순서와 어긋나지 않게 한다. (예전 열 단위 flex 배치는
  // 첫 열을 다 지나야 다음 열로 넘어갔다.)
  // 행 단위 4px, 각 항목이 이미지 비율+캡션 높이만큼 행을 차지하고
  // dense 흐름이 빈틈을 메운다. append 시 기존 항목 위치는 바뀌지 않는다.
  useIsomorphicLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const update = () => setContainerWidth(grid.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [ready]);

  const columnWidth =
    containerWidth > 0
      ? (containerWidth - 16 * (columnCount - 1)) / columnCount
      : 260;
  const rowSpanFor = (item: GalleryItem) => {
    const ratio = ratios[item.id] ?? 1;
    // 이미지 높이 + 캡션(제목·아티스트 두 줄, 약 58px) + 아래 간격 16px
    const height = columnWidth / ratio + 58 + 16;
    return Math.max(1, Math.ceil(height / 4));
  };

  const skeletonColumns = useMemo(
    () =>
      Array.from({ length: columnCount }, (_, col) =>
        [0.9, 1.3, 0.75].map((ratio, i) => ({ key: `${col}-${i}`, ratio })),
      ),
    [columnCount],
  );

  return (
    <div className="w-full">
      <PageHeader
        word="Gallery"
        title="보컬로이드 갤러리"
        description="보컬로이드 팬 아트를 감상하고, 멋진 아티스트들을 만나보세요."
        className="mb-10"
        titleClassName="text-neutral-900 dark:text-neutral-50"
        descriptionClassName="mt-2 text-sm text-neutral-500 sm:text-base dark:text-neutral-400"
        aside={
          <p className="text-sm tabular-nums text-neutral-500 dark:text-neutral-400" aria-live="polite">
            전체 {total}개 중 {ready ? displayedItems.length : 0}개
          </p>
        }
      />

      {!ready ? (
        <div className="flex gap-4" aria-hidden>
          {skeletonColumns.map((col, colIndex) => (
            <div key={colIndex} className="flex flex-1 flex-col gap-4">
              {col.map(({ key, ratio }) => (
                <div
                  key={key}
                  className="w-full animate-pulse rounded-xl bg-neutral-200 dark:bg-neutral-800"
                  style={{ aspectRatio: String(ratio) }}
                />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={gridRef}
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
            gridAutoRows: '4px',
            gridAutoFlow: 'dense',
            columnGap: '16px',
          }}
        >
          {displayedItems.map((item) => {
            const ratio = ratios[item.id] ?? 1;
            return (
              <motion.button
                key={item.id}
                onClick={(e) => {
                  triggerRef.current = e.currentTarget;
                  setSelectedItem(item);
                }}
                aria-label={`${item.title} - ${item.artist} 이미지 보기`}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '0px 0px -40px 0px' }}
                transition={{ duration: 0.4, ease: EASE_OUT }}
                style={{ gridRowEnd: `span ${rowSpanFor(item)}` }}
                className="group relative block w-full cursor-pointer self-start overflow-hidden rounded-xl border-none bg-neutral-100 p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-miku-400 dark:bg-neutral-900"
              >
                <Image
                  src={item.imageUrl}
                  alt={item.title}
                  width={600}
                  height={Math.round(600 / ratio)}
                  sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
                  className="h-auto w-full transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 flex justify-end p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
                  aria-hidden
                >
                  <span className="rounded-full bg-black/45 p-2 text-white">
                    <ExternalLink size={16} aria-hidden />
                  </span>
                </span>
                <span className="block px-3 py-2.5">
                  <span className="block truncate text-sm font-bold text-neutral-900 dark:text-neutral-50">
                    {item.title}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                    <User size={12} aria-hidden />
                    <span className="truncate">{item.artist}</span>
                  </span>
                </span>
              </motion.button>
            );
          })}
        </div>
      )}

      {loadingMore && (
        <div className="mt-4 flex gap-4" aria-hidden>
          {skeletonColumns.map((col, colIndex) => (
            <div key={colIndex} className="flex-1">
              <div
                className="w-full animate-pulse rounded-xl bg-neutral-200 dark:bg-neutral-800"
                style={{ aspectRatio: String(col[0].ratio) }}
              />
            </div>
          ))}
        </div>
      )}

      {hasMore ? (
        <>
          <div ref={sentinelRef} className="h-1" aria-hidden />
          {/* 무한 스크롤만으로는 키보드 사용자가 다음 배치를 명시적으로
              불러올 수 없어 더보기 버튼을 함께 둔다. */}
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-neutral-300 px-6 py-2.5 text-sm font-bold text-neutral-800 transition-colors hover:border-miku-400 hover:text-miku-600 disabled:opacity-50 dark:border-[var(--line)] dark:text-neutral-100 dark:hover:text-miku-400"
            >
              {loadingMore
                ? '불러오는 중...'
                : `더보기 (${displayedItems.length} / ${total})`}
            </button>
          </div>
        </>
      ) : (
        ready && (
          <p className="mt-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
            모든 작품을 불러왔어요. 전체 {total}개 중 {displayedItems.length}개
          </p>
        )
      )}

      <dialog
        ref={dialogRef}
        onClose={() => {
          setSelectedItem(null);
          // 닫으면 열었던 썸네일로 포커스를 되돌린다.
          triggerRef.current?.focus();
        }}
        onClick={(e) => {
          // 배경(다이얼로그 자체) 클릭 시 닫기
          if (e.target === dialogRef.current) setSelectedItem(null);
        }}
        aria-label={selectedItem ? `${selectedItem.title} 상세 보기` : undefined}
        className="gallery-dialog m-auto w-[min(42rem,92vw)] max-w-[92vw] bg-transparent p-0 backdrop:bg-black/80"
      >
        {selectedItem && (
          <div ref={modalContentRef} tabIndex={-1} className="relative w-full outline-none">
            <button
              onClick={handlePrevious}
              aria-label={previousItem ? `이전 이미지: ${previousItem.title}` : '이전 이미지'}
              className="absolute left-2 top-1/2 z-50 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 sm:left-4"
            >
              <ChevronLeft size={32} aria-hidden />
            </button>
            <button
              onClick={handleNext}
              aria-label={nextItem ? `다음 이미지: ${nextItem.title}` : '다음 이미지'}
              className="absolute right-2 top-1/2 z-50 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 sm:right-4"
            >
              <ChevronRight size={32} aria-hidden />
            </button>

            <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-[var(--card)]">
              <div className="shrink-0 p-4 pb-0 sm:p-6 sm:pb-0">
                <Image
                  src={selectedItem.imageUrl}
                  alt={selectedItem.title}
                  width={selectedItem.width}
                  height={selectedItem.height}
                  sizes="(max-width: 767px) 100vw, 896px"
                  className="h-auto max-h-[60vh] w-full rounded-xl object-contain"
                />
              </div>

              <div className="grow overflow-y-auto p-4 sm:p-6">
                <h2 className="text-2xl font-bold tracking-wide text-[var(--ink)] sm:text-3xl">
                  {selectedItem.title}
                </h2>
                <Link
                  href={selectedItem.artistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--chip-bg)] px-3 py-1.5 text-sm font-semibold text-[var(--ink-body)] transition-colors hover:text-miku-600 dark:hover:text-miku-400"
                >
                  <User size={16} aria-hidden />
                  <span>{selectedItem.artist}</span>
                </Link>
                <p className="mt-4 leading-relaxed text-[var(--muted-strong)]">
                  {selectedItem.content || '이 이미지에 대한 설명이 아직 없습니다. 원본 게시물에서 자세한 내용을 확인해보세요.'}
                </p>
              </div>

              <div className="grid shrink-0 grid-cols-2 gap-3 p-4 pt-0 sm:p-6 sm:pt-0">
                <Link
                  href={selectedItem.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-miku-400 px-4 py-3 font-bold text-miku-ink transition-colors hover:bg-miku-300"
                >
                  <ExternalLink size={18} aria-hidden />
                  <span>원본 보기</span>
                </Link>
                <button
                  onClick={() => setSelectedItem(null)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[var(--line)] px-4 py-3 font-bold text-[var(--ink-body)] transition-colors hover:bg-[var(--hover-surface)]"
                >
                  <X size={18} aria-hidden />
                  <span>닫기</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

export default function GalleryPage() {
  return (
    <Suspense>
      <GalleryContent />
    </Suspense>
  );
}
