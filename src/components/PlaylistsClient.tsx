'use client';

import { useEffect, useRef, useState } from 'react';
import PlaylistCard from '@/components/PlaylistCard';
import Pagination from '@/components/Pagination';
import { PageHeader } from '@/components/PageHeader';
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

type PlaylistTab = 'official' | 'unofficial';

function parseTabParam(value: string | null): PlaylistTab {
  return value === 'unofficial' ? 'unofficial' : 'official';
}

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

  const officialCount = playlists.filter((p) => p.isOfficial).length;
  const unofficialCount = playlists.length - officialCount;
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
      <PageHeader
        word="PLAYLIST"
        title="보컬로이드 플리"
        description="사이트 공식 플리와 유저들이 추천한 비공식 플리를 나눠서, 유튜브 플레이리스트로 바로 들어보세요."
      />

      <div
        role="tablist"
        aria-label="플레이리스트 구분"
        className="mb-10 grid grid-cols-2 gap-1 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--panel-soft)] p-1 sm:mb-12"
      >
        {(
          [
            { value: 'official', label: '공식 플리', count: officialCount },
            {
              value: 'unofficial',
              label: '비공식 플리',
              count: unofficialCount,
            },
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
              className={`min-h-11 rounded-full px-3 text-sm font-extrabold transition-colors sm:text-base ${
                selected
                  ? 'bg-[var(--ink)] text-[var(--bg)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {option.label}
              <span className="ml-1.5 text-xs font-bold opacity-70">
                {option.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 추천 플리 (공식·비공식 각각 isSlider 최대 3개) */}
      {sliderPlaylists.length > 0 && (
        <section aria-label="추천 플리">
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
              <PlaylistCard
                key={`${playlist.platform}-${playlist.id}`}
                playlistId={playlist.id}
                platform={playlist.platform}
                playlistTitle={playlist.title}
                description={playlist.description}
                creator={playlist.creator}
                index={index}
              />
            ))}
          </div>
        </section>
      )}

      {/* 전체 플레이리스트: 섹션 간격 모바일 3rem / 데스크톱 4rem */}
      <section
        id="bocalo-ply-section"
        aria-label="플리 목록"
        className={`scroll-mt-24 ${sliderPlaylists.length > 0 ? 'mt-12 sm:mt-16' : ''}`}
      >
        <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)]">
          <span
            className="block text-[11px] font-black uppercase tracking-[0.18em] text-[var(--accent)]"
            aria-hidden
          >
            All Playlists
          </span>
          <span className="mt-1 block">플리 목록</span>
        </h2>

        {sortedPlaylists.length === 0 ? (
          <p className="mt-4 rounded-2xl border-[1.5px] border-dashed border-[var(--line)] px-4 py-16 text-center text-sm text-[var(--muted)] sm:mt-6">
            {tabPlaylists.length === 0
              ? `${tab === 'official' ? '공식' : '비공식'} 플레이리스트가 없습니다.`
              : '추천 플리 외에 표시할 플레이리스트가 없습니다.'}
          </p>
        ) : (
          <>
            <div className="mt-4 mb-5 flex items-center justify-between gap-3 sm:mt-6 sm:mb-6">
              <span className="text-sm font-bold text-[var(--muted)]">
                총 {sortedPlaylists.length}개
              </span>
              <SortToggle
                value={sort}
                onChange={handleSortChange}
                ariaLabel="플리 목록 정렬"
              />
            </div>
            <ListTransition
              transitionKey={`${tab}-${sort}-${effectivePage}`}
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
              ariaLabel="플리 목록 페이지 이동"
            />
          </>
        )}
      </section>
    </>
  );
}
