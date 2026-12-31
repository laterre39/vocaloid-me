'use client';

import { useEffect, useRef, useState } from 'react';
import PlaylistCard from '@/components/PlaylistCard';
import FeaturedPlaylists from '@/components/FeaturedPlaylists';
import Pagination from '@/components/Pagination';
import { ListTransition } from '@/components/motion';
import { SortToggle, parseSortParam, type ListSort } from '@/components/SortToggle';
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

interface PlaylistsClientProps {
  playlists: VocaPlaylist[];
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
  useUrlChangeEffect(onUrlChange, (params) => {
    setCurrentPage(parsePageParam(params.get('page')));
    setSort(parseSortParam(params.get('sort')));
  });
  const [targetPlaylistId, setTargetPlaylistId] = useState<string | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sliderPlaylists = playlists
    .filter((p) => p.isSlider)
    .sort((a, b) => a.featuredOrder - b.featuredOrder || b.sortId - a.sortId)
    .slice(0, 3);
  // 추천 플리는 위 추천 영역에서 완결되므로 아래 목록에서는 제외한다.
  // 목록은 등록 순서 기준 정렬 (기본 최신순·오래된순 토글).
  const sortedPlaylists = playlists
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

  // 메인 위젯 등에서 #playlist-{platform}-{id} 해시로 들어오면 해당 카드 페이지로 이동
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash.startsWith('playlist-')) return;
    // 추천 플리는 목록에 없으므로 추천 카드 자체를 하이라이트한다.
    if (sliderPlaylists.some((p) => `playlist-${p.platform}-${p.id}` === hash)) {
      setTargetPlaylistId(hash);
      updateParams({}, 'replace', { clearHash: true });
      return;
    }
    const index = sortedPlaylists.findIndex(
      (p) => `playlist-${p.platform}-${p.id}` === hash,
    );
    if (index === -1) return;
    const targetPage = Math.floor(index / ITEMS_PER_PAGE) + 1;
    setCurrentPage(targetPage);
    setTargetPlaylistId(hash);
    // 해시를 소비하고 ?page=를 점프한 페이지로 맞춰 새로고침해도 유지되게 한다.
    updateParams(
      { page: targetPage <= 1 ? null : String(targetPage) },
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
      {/* 추천 플리 (isSlider 최대 3개) */}
      {sliderPlaylists.length > 0 && (
        <section aria-label="추천 플리">
          <div className="relative mb-8 overflow-hidden rounded-[1.75rem] border-[1.5px] border-[var(--line)] bg-[var(--mint-band)] px-5 py-7 sm:px-8 sm:py-9">
            <span aria-hidden className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 select-none text-[7rem] font-black leading-none tracking-tighter text-transparent opacity-40 [-webkit-text-stroke:1.5px_var(--color-miku-400)] sm:text-[10rem]">39</span>
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-miku-600 dark:text-miku-400">Featured Playlists</p>
            <h1 className="relative mt-2 text-3xl font-black tracking-tight text-[var(--ink)] sm:text-4xl">추천 플리</h1>
            <p className="relative mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">큐레이터가 골라둔 플레이리스트를 대표 트랙 커버와 함께 먼저 만나보세요.</p>
          </div>
          <FeaturedPlaylists playlists={sliderPlaylists} layout="page" />
        </section>
      )}

      {/* 전체 플레이리스트: 섹션 간격 모바일 3rem / 데스크톱 4rem */}
      <section
        id="bocalo-ply-section"
        aria-label="보카로 플리"
        className={`scroll-mt-24 ${sliderPlaylists.length > 0 ? 'mt-12 sm:mt-16' : ''}`}
      >
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3 border-b-[1.5px] border-[var(--ink)] pb-4">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-miku-600 dark:text-miku-400">All Playlists</p>
            {sliderPlaylists.length > 0 ? (
              <h2 className="mt-1 text-2xl font-black tracking-tight text-[var(--ink)] sm:text-3xl">보카로 플리</h2>
            ) : (
              <h1 className="mt-1 text-2xl font-black tracking-tight text-[var(--ink)] sm:text-3xl">보카로 플리</h1>
            )}
            <p className="mt-1 text-sm text-[var(--muted)]">추천 플리를 제외한 전체 목록입니다.</p>
          </div>
        </div>

        {sortedPlaylists.length === 0 ? (
          <p className="rounded-2xl border-[1.5px] border-dashed border-[var(--line)] px-4 py-16 text-center text-sm text-[var(--muted)]">
            {playlists.length === 0
              ? '표시할 플레이리스트가 없습니다.'
              : '추천 플리 외에 표시할 플레이리스트가 없습니다.'}
          </p>
        ) : (
          <>
            <div className="mb-5 flex items-center justify-between gap-3 sm:mb-6">
              <span className="text-sm font-bold text-[var(--muted)]">
                총 {sortedPlaylists.length}개
              </span>
              <SortToggle
                value={sort}
                onChange={handleSortChange}
                ariaLabel="보카로 플리 정렬"
              />
            </div>
            <ListTransition
              transitionKey={`${sort}-${effectivePage}`}
              className="flex flex-col gap-6 sm:gap-8"
            >
              {paginatedPlaylists.map((playlist, index) => (
                <PlaylistCard
                  key={`${playlist.platform}-${playlist.id}`}
                  playlistId={playlist.id}
                  platform={playlist.platform}
                  playlistTitle={playlist.title}
                  description={playlist.description}
                  creator={playlist.creator}
                  index={(effectivePage - 1) * ITEMS_PER_PAGE + index}
                />
              ))}
            </ListTransition>
            <Pagination
              currentPage={effectivePage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              ariaLabel="보카로 플리 페이지 이동"
            />
          </>
        )}
      </section>
    </>
  );
}
