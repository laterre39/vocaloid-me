'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import PlaylistCard from '@/components/PlaylistCard';
import Pagination from '@/components/Pagination';
import { PageHeader } from '@/components/PageHeader';
import { EASE_OUT, ListTransition } from '@/components/motion';
import {
  ListCountText,
  parseSortParam,
  type ListSort,
} from '@/components/SortToggle';
import { VocaPlaylist } from '@/services/playlistService';
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from '@/hooks/useUrlListState';


const ITEMS_PER_PAGE = 5;
const HIGHLIGHT_CLASSES = [
  'ring-2',
  'ring-miku-400',
  'ring-offset-2',
  'ring-offset-white',
  'dark:ring-offset-neutral-900',
];

type PlaylistTab = 'official' | 'unofficial';

function parseTabParam(value: string | null): PlaylistTab {
  return value === 'unofficial' ? 'unofficial' : 'official';
}

interface PlaylistsClientProps {
  playlists: VocaPlaylist[];
}

/**
 * 카드 등장 래퍼. 탭·정렬·페이지 전환으로 다시 마운트될 때
 * 순서대로 살짝 떠오르며 나타난다. reduced-motion에서는
 * MotionProvider 설정으로 이동 없이 페이드만 남는다.
 */
function CardEntrance({
  order,
  children,
}: {
  order: number;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        ease: EASE_OUT,
        delay: Math.min(order, 4) * 0.05,
      }}
    >
      {children}
    </motion.div>
  );
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';
}

export default function PlaylistsClient({ playlists }: PlaylistsClientProps) {
  const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
  const [currentPage, setCurrentPage] = useState(() =>
    parsePageParam(initialParams.get('page')),
  );
  const [sort, setSort] = useState<ListSort>(() =>
    parseSortParam(initialParams.get('sort')),
  );
  const [tab, setTab] = useState<PlaylistTab>(() =>
    parseTabParam(initialParams.get('tab')),
  );
  useUrlChangeEffect(onUrlChange, (params) => {
    setCurrentPage(parsePageParam(params.get('page')));
    setSort(parseSortParam(params.get('sort')));
    setTab(parseTabParam(params.get('tab')));
  });
  const [targetPlaylistId, setTargetPlaylistId] = useState<string | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tabPlaylists = playlists.filter((p) =>
    tab === 'official' ? p.isOfficial : !p.isOfficial,
  );
  const sliderPlaylists = tabPlaylists
    .filter((p) => p.isSlider)
    .sort((a, b) => a.featuredOrder - b.featuredOrder || b.sortId - a.sortId)
    .slice(0, 3);
  // 추천 플리는 위 추천 영역에만 표시하고 아래 목록에서는 제외한다.
  // 목록은 등록 순서 기준 정렬 (기본 최신순·오래된순 토글).
  const sortedPlaylists = tabPlaylists
    .filter((p) => !p.isSlider)
    .sort((a, b) => (sort === 'new' ? b.sortId - a.sortId : a.sortId - b.sortId));

  const totalPages = Math.max(1, Math.ceil(sortedPlaylists.length / ITEMS_PER_PAGE));
  // 범위 밖 ?page=로 들어와도 빈 목록이 되지 않게 표시 페이지를 클램프하고,
  // URL도 replace로 맞춘다 (해시는 딥링크 처리 전이라 그대로 둔다).
  const effectivePage = Math.min(Math.max(currentPage, 1), totalPages);
  useEffect(() => {
    if (currentPage !== effectivePage) {
      updateParams(
        { page: effectivePage <= 1 ? null : String(effectivePage) },
        'replace',
      );
    }
  }, [currentPage, effectivePage, updateParams]);
  const paginatedPlaylists = sortedPlaylists.slice(
    (effectivePage - 1) * ITEMS_PER_PAGE,
    effectivePage * ITEMS_PER_PAGE,
  );

  // 페이지 전환 스크롤은 새 목록이 렌더된 뒤에 해야 한다. 클릭 핸들러에서
  // 바로 smooth 스크롤을 시작하면 목록 교체로 높이가 바뀌며 취소된다.
  const pendingPageScrollRef = useRef(false);
  useEffect(() => {
    if (!pendingPageScrollRef.current) return;
    pendingPageScrollRef.current = false;
    document
      .getElementById('bocalo-ply-section')
      ?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, [effectivePage]);

  const handlePageChange = (page: number) => {
    const nextPage = Math.min(Math.max(page, 1), totalPages);
    if (nextPage === effectivePage) return;
    pendingPageScrollRef.current = true;
    setCurrentPage(nextPage);
    // 수동 이동 후에는 해시 딥링크가 남아 ?page=와 충돌하지 않게 지운다.
    updateParams(
      { page: nextPage <= 1 ? null : String(nextPage) },
      'push',
      { clearHash: true },
    );
  };

  const handleSortChange = (nextSort: ListSort) => {
    if (nextSort === sort) return;
    setSort(nextSort);
    setCurrentPage(1);
    updateParams(
      { sort: nextSort === 'old' ? 'old' : null, page: null },
      'push',
      { clearHash: true },
    );
  };

  const handleTabChange = (nextTab: PlaylistTab) => {
    if (nextTab === tab) return;
    setTab(nextTab);
    setCurrentPage(1);
    updateParams(
      { tab: nextTab === 'unofficial' ? 'unofficial' : null, page: null },
      'push',
      { clearHash: true },
    );
  };

  // 메인 위젯 등에서 #playlist-{platform}-{id} 해시로 들어오면 해당 카드로 이동
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash.startsWith('playlist-')) return;
    const target = playlists.find(
      (p) => `playlist-${p.platform}-${p.id}` === hash,
    );
    if (!target) return;
    const targetTab: PlaylistTab = target.isOfficial
      ? 'official'
      : 'unofficial';
    setTab(targetTab);
    // 추천 플리는 목록에 없으므로 추천 영역의 카드 자체를 하이라이트한다.
    if (target.isSlider) {
      setCurrentPage(1);
      setTargetPlaylistId(hash);
      updateParams(
        {
          tab: targetTab === 'unofficial' ? 'unofficial' : null,
          page: null,
        },
        'replace',
        { clearHash: true },
      );
      return;
    }
    const targetList = playlists
      .filter((p) => p.isOfficial === target.isOfficial && !p.isSlider)
      .sort((a, b) =>
        sort === 'new' ? b.sortId - a.sortId : a.sortId - b.sortId,
      );
    const index = targetList.findIndex(
      (p) => `playlist-${p.platform}-${p.id}` === hash,
    );
    if (index === -1) return;
    const targetPage = Math.floor(index / ITEMS_PER_PAGE) + 1;
    setCurrentPage(targetPage);
    setTargetPlaylistId(hash);
    // 해시를 소비하고 탭·?page=를 맞춰 새로고침해도 유지되게 한다.
    updateParams(
      {
        tab: targetTab === 'unofficial' ? 'unofficial' : null,
        page: targetPage <= 1 ? null : String(targetPage),
      },
      'replace',
      { clearHash: true },
    );
    // 최초 진입 시 한 번만 처리한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!targetPlaylistId) return;
    const timer = setTimeout(() => {
      const element = document.getElementById(targetPlaylistId);
      if (!element) return;
      element.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      element.classList.add(...HIGHLIGHT_CLASSES);
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = setTimeout(() => {
        element.classList.remove(...HIGHLIGHT_CLASSES);
      }, 2000);
      setTargetPlaylistId(null);
    }, 100);
    return () => clearTimeout(timer);
  }, [currentPage, targetPlaylistId]);

  useEffect(
    () => () => {
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    },
    [],
  );

  return (
    <>
      {/*
        음악 서비스의 카테고리 페이지처럼 제목·설명과 구분 전환을 한 헤더 행으로 묶는다.
        태블릿 이상에서는 세그먼트를 오른쪽에 두고, 모바일에서는 설명 아래 전체 너비로 둔다.
      */}
      <div className="mb-8 grid items-end gap-6 sm:mb-10 md:grid-cols-[minmax(0,1fr)_auto] md:gap-8">
        <PageHeader
          word="PLAYLIST"
          title="보컬로이드 플리"
          description="에디터가 고른 플리부터 리스너가 추천한 플리까지, 취향에 맞는 보카로 플리를 들어보세요."
          className="mb-0 min-w-0"
          descriptionClassName="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]"
        />

        <div
          role="tablist"
          aria-label="플레이리스트 구분"
          className="grid w-full grid-cols-2 gap-1 rounded-full border border-[var(--line)] bg-[var(--panel-soft)] p-1 md:w-auto"
        >
          {(
            [
              { value: 'official', label: '에디터 픽' },
              { value: 'unofficial', label: '리스너 추천' },
            ] as const
          ).map((option) => {
            const selected = tab === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleTabChange(option.value)}
                className={`relative min-h-11 rounded-full px-[18px] py-2 text-[15px] font-extrabold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miku-400 md:min-w-28 md:text-base ${
                  selected
                    ? 'text-[var(--bg)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {/* 선택 알약은 layoutId로 탭 사이를 부드럽게 이동한다. */}
                {selected && (
                  <motion.span
                    aria-hidden
                    layoutId="playlist-tab-indicator"
                    transition={{ duration: 0.28, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-full bg-[var(--ink)]"
                  />
                )}
                <span className="relative">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 추천 플리 (공식·비공식 각각 isSlider 최대 3개) */}
      {sliderPlaylists.length > 0 && (
        <ListTransition transitionKey={`featured-${tab}`}>
        <section
          aria-label="추천 플리"
          className="rounded-[20px] bg-[var(--mint-band)] px-4 py-6 sm:px-6 sm:py-8"
        >
          <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)]">
            <span
              className="block text-[11px] font-black uppercase tracking-[0.18em] text-[var(--accent)]"
              aria-hidden
            >
              Featured
            </span>
            <span className="mt-1 block">추천 플리</span>
          </h2>
          {/* 추천도 아래 플리 목록과 같은 카드 디자인으로 표시한다. */}
          <div className="mt-4 flex flex-col gap-6 sm:mt-6 sm:gap-8">
            {sliderPlaylists.map((playlist, index) => (
              <CardEntrance
                key={`${playlist.platform}-${playlist.id}`}
                order={index}
              >
                <PlaylistCard
                  playlistId={playlist.id}
                  platform={playlist.platform}
                  playlistTitle={playlist.title}
                  description={playlist.description}
                  creator={playlist.creator}
                  index={index}
                />
              </CardEntrance>
            ))}
          </div>
        </section>
        </ListTransition>
      )}

      <section
        id="bocalo-ply-section"
        aria-label="플리 목록"
        className={`scroll-mt-24 ${
          sliderPlaylists.length > 0 ? 'mt-12 sm:mt-14' : ''
        }`}
      >
        {/*
          목록 툴바: 제목·개수는 왼쪽, 정렬은 오른쪽에 둔다.
          정렬은 카테고리 세그먼트보다 낮은 위계의 텍스트 토글로 표현한다.
        */}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <h2 className="min-w-0 text-lg font-extrabold tracking-tight text-[var(--ink)]">
            <span
              className="block text-[11px] font-black uppercase tracking-[0.18em] text-[var(--accent)]"
              aria-hidden
            >
              All Playlists
            </span>
            <span className="mt-1 flex min-w-0 items-baseline gap-2">
              <span className="shrink-0">플리 목록</span>
              <ListCountText count={sortedPlaylists.length} unit="개" />
            </span>
          </h2>

          {sortedPlaylists.length > 0 && (
            <div
              role="group"
              aria-label="플리 목록 정렬"
              className="flex shrink-0 items-center"
            >
              {(
                [
                  { value: 'new', label: '최신순' },
                  { value: 'old', label: '오래된순' },
                ] as const
              ).map((option, index) => {
                const selected = sort === option.value;
                return (
                  <span key={option.value} className="flex items-center">
                    {index > 0 && (
                      <span
                        aria-hidden
                        className="mx-1 h-3 w-px bg-[var(--line)]"
                      />
                    )}
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSortChange(option.value)}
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
          )}
        </div>

        {sortedPlaylists.length === 0 ? (
          <ListTransition transitionKey={`empty-${tab}`}>
            <p className="mt-4 rounded-2xl border-[1.5px] border-dashed border-[var(--line)] px-4 py-16 text-center text-sm text-[var(--muted)] sm:mt-6">
              {tabPlaylists.length === 0
                ? `${tab === 'official' ? '에디터 픽' : '리스너 추천'} 플레이리스트가 없습니다.`
                : '추천 플리 외에 표시할 플레이리스트가 없습니다.'}
            </p>
          </ListTransition>
        ) : (
          <>
            <ListTransition
              transitionKey={`${tab}-${sort}-${effectivePage}`}
              className="mt-5 flex flex-col gap-6 sm:mt-6 sm:gap-8"
            >
              {paginatedPlaylists.map((playlist, index) => (
                <CardEntrance
                  key={`${playlist.platform}-${playlist.id}`}
                  order={index}
                >
                  <PlaylistCard
                    playlistId={playlist.id}
                    platform={playlist.platform}
                    playlistTitle={playlist.title}
                    description={playlist.description}
                    creator={playlist.creator}
                    index={(effectivePage - 1) * ITEMS_PER_PAGE + index}
                  />
                </CardEntrance>
              ))}
            </ListTransition>
            <Pagination
              currentPage={effectivePage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              ariaLabel="플리 목록 페이지 이동"
            />
          </>
        )}
      </section>
    </>
  );
}
