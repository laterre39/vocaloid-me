'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ExternalLink } from 'lucide-react';
import Pagination from '@/components/Pagination';
import { ListTransition } from '@/components/motion';
import { SortToggle, parseSortParam, type ListSort } from '@/components/SortToggle';
import type { CuratedAlbum } from '@/services/albumService';
import { formatProducerLine } from '@/lib/albumArtist';
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from '@/hooks/useUrlListState';


const ITEMS_PER_PAGE = 10;
const VISIBLE_LINK_COUNT = 4;

/** 발매일 '2009-10-11' → '2009. 10. 11.', 없으면 연도만. */
function releaseLabel(album: CuratedAlbum): string {
  if (album.releaseDate) {
    const [year, month, day] = album.releaseDate.split('-');
    if (year && month && day) {
      return `${year}. ${Number(month)}. ${Number(day)}.`;
    }
  }
  return album.releaseYear ? String(album.releaseYear) : '';
}

/**
 * 앨범 목록 (페이지당 10개).
 * 추천 쇼케이스 앵커(#album-{vocadbId} 또는 직접 등록 #album-manual-{id})가
 * 다른 페이지의 앨범을 가리키면
 * 해당 페이지로 전환한 뒤 그 앨범 위치로 스크롤한다.
 */
export function AlbumListClient({ albums }: { albums: CuratedAlbum[] }) {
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
  const [expandedLinkIds, setExpandedLinkIds] = useState<Set<number>>(
    () => new Set(),
  );
  const listTopRef = useRef<HTMLDivElement>(null);
  const pendingScrollIdRef = useRef<string | null>(null);

  // 전체 목록은 등록 순서 기준 정렬 (기본 최신순). 추천 쇼케이스는 기존 순서 유지.
  const sortedAlbums = [...albums].sort((a, b) =>
    sort === 'new' ? b.id - a.id : a.id - b.id,
  );
  const totalPages = Math.max(1, Math.ceil(sortedAlbums.length / ITEMS_PER_PAGE));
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
  const paginatedAlbums = sortedAlbums.slice(
    (effectivePage - 1) * ITEMS_PER_PAGE,
    effectivePage * ITEMS_PER_PAGE,
  );

  const goToAlbum = useCallback(
    (anchorId: string, mode: 'push' | 'replace' = 'replace') => {
      const index = sortedAlbums.findIndex((album) => album.anchorId === anchorId);
      if (index < 0) return false;
      const targetPage = Math.floor(index / ITEMS_PER_PAGE) + 1;
      const elementId = anchorId;
      if (targetPage === effectivePage) {
        document.getElementById(elementId)?.scrollIntoView();
      } else {
        pendingScrollIdRef.current = elementId;
        setCurrentPage(targetPage);
      }
      // 해시를 소비하고 ?page=를 점프한 페이지로 맞춰 새로고침해도 유지되게 한다.
      updateParams(
        { page: targetPage <= 1 ? null : String(targetPage) },
        mode,
        { clearHash: true },
      );
      return true;
    },
    [sortedAlbums, effectivePage, updateParams],
  );

  // 페이지 전환 후 대기 중인 앨범으로 스크롤
  useEffect(() => {
    const elementId = pendingScrollIdRef.current;
    if (!elementId) return;
    pendingScrollIdRef.current = null;
    document.getElementById(elementId)?.scrollIntoView();
  }, [currentPage]);

  // 해시로 직접 진입하거나 해시가 바뀐 경우.
  // goToAlbum은 페이지가 바뀔 때마다 새로 만들어지므로 ref로 참조해
  // 수동 페이지 전환 때 해시 앨범 페이지로 되돌아가지 않게 한다.
  const goToAlbumRef = useRef(goToAlbum);
  goToAlbumRef.current = goToAlbum;
  useEffect(() => {
    const syncFromHash = () => {
      const match = window.location.hash.match(/^#(album-(?:manual-)?\d+)$/);
      if (match) goToAlbumRef.current(match[1]);
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  // 쇼케이스 앵커 클릭: 같은 해시를 다시 눌러도 동작하게 가로챈다
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>(
        'a[href^="#album-"]',
      );
      if (!anchor) return;
      const match = anchor
        .getAttribute('href')
        ?.match(/^#(album-(?:manual-)?\d+)$/);
      if (!match) return;
      if (goToAlbum(match[1], 'push')) {
        event.preventDefault();
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [goToAlbum]);

  // 페이지 전환 스크롤은 새 목록이 렌더된 뒤에 해야 한다. 클릭 핸들러에서
  // 바로 스크롤하면 목록 교체로 높이가 바뀌며 취소될 수 있다.
  const pendingPageScrollRef = useRef(false);
  useEffect(() => {
    if (!pendingPageScrollRef.current) return;
    pendingPageScrollRef.current = false;
    listTopRef.current?.scrollIntoView();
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

  return (
    <>
          <div ref={listTopRef} className="scroll-mt-24 border-t border-[var(--line)] pt-10">
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)]">
              <span
                className="block text-[11px] font-black uppercase tracking-[0.18em] text-[var(--accent)]"
                aria-hidden
              >
                All Albums
              </span>
              <span className="mt-1 block">앨범 목록</span>
            </h2>
            <div className="mt-4 mb-5 flex items-center justify-between gap-3 sm:mt-6 sm:mb-6">
              <span className="text-sm font-bold text-[var(--muted)]">
                총 {albums.length}장
              </span>
              <SortToggle
                value={sort}
                onChange={handleSortChange}
                ariaLabel="앨범 목록 정렬"
              />
            </div>
          </div>
          <ListTransition transitionKey={`${sort}-${effectivePage}`}>
          <ul>
          {paginatedAlbums.map((album) => (
            <li
              key={album.id}
              id={album.anchorId}
              className="grid scroll-mt-24 grid-cols-[80px_minmax(0,1fr)] gap-3.5 border-t border-[var(--line)] py-5 first:border-t-0 first:pt-0 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-6 sm:py-6"
            >
              {album.coverUrl ? (
                <Image
                  unoptimized
                  src={album.coverUrl}
                  alt={`${album.name} 커버`}
                  width={280}
                  height={280}
                  className="aspect-square w-full rounded-xl object-cover ring-[1.5px] ring-black/10 dark:ring-white/10"
                />
              ) : (
                <div
                  aria-hidden
                  className="flex aspect-square w-full items-center justify-center rounded-xl bg-[var(--mint-band)] text-2xl font-black text-[var(--accent)]"
                >
                  ♪
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-base leading-snug font-extrabold tracking-tight break-keep text-[var(--ink)] sm:text-xl">
                  {album.name}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed break-keep text-[var(--muted)] sm:text-sm">
                  {album.artistString}
                  {releaseLabel(album) ? ` · ${releaseLabel(album)}` : ''}
                </p>
                {(() => {
                  // 메타 한 줄이 길어지지 않게 장르 3개·보컬로이드 4명까지만.
                  const vocalists =
                    album.vocalists.length > 4
                      ? [
                          ...album.vocalists.slice(0, 4),
                          `외 ${album.vocalists.length - 4}명`,
                        ]
                      : album.vocalists;
                  const meta = [
                    album.discType,
                    ...album.genres.slice(0, 3),
                    ...vocalists,
                  ].filter(Boolean);
                  return meta.length > 0 ? (
                    <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed break-keep text-[var(--muted)] sm:line-clamp-none">
                      {meta.join(' · ')}
                    </p>
                  ) : null;
                })()}
                {album.producers.length > 1 &&
                  formatProducerLine(album.producers) !==
                    album.artistString && (
                    <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed break-keep text-[var(--muted)] sm:line-clamp-none">
                      참여 프로듀서 {formatProducerLine(album.producers)}
                    </p>
                  )}
                {album.comment && (
                  <p className="mt-2.5 max-w-2xl text-sm leading-[1.7] break-keep text-[var(--ink)] sm:mt-3 sm:leading-[1.75]">
                    {album.comment}
                  </p>
                )}
                {album.tracks.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="w-full text-[13px] font-bold text-[var(--ink)] sm:mr-1 sm:w-auto">
                      추천 트랙
                    </span>
                    {album.tracks.map((track, index) => (
                      <span
                        key={`${track.name}-${index}`}
                        className="inline-flex max-w-full items-center rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-bold break-keep text-[var(--muted)]"
                      >
                        {track.name}
                      </span>
                    ))}
                  </div>
                )}
                {album.purchaseLinks.length > 0 &&
                  (() => {
                    const expanded = expandedLinkIds.has(album.id);
                    const visibleLinks = expanded
                      ? album.purchaseLinks
                      : album.purchaseLinks.slice(0, VISIBLE_LINK_COUNT);
                    const hiddenCount =
                      album.purchaseLinks.length - VISIBLE_LINK_COUNT;
                    return (
                      <div className="mt-3.5 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2">
                        {visibleLinks.map((link, index) => (
                          <a
                            key={`${link.description}-${index}`}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${album.name} ${link.description} (새 창)`}
                            className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] px-2.5 text-[13px] font-bold text-[var(--ink)] transition-colors hover:border-miku-400 hover:text-[var(--accent)] sm:px-3"
                          >
                            <span className="truncate">{link.description}</span>
                            <ExternalLink
                              size={13}
                              aria-hidden
                              className="shrink-0"
                            />
                          </a>
                        ))}
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() =>
                              setExpandedLinkIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(album.id)) {
                                  next.delete(album.id);
                                } else {
                                  next.add(album.id);
                                }
                                return next;
                              })
                            }
                            className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-dashed border-[var(--line)] px-2.5 text-[13px] font-bold text-[var(--muted)] transition-colors hover:border-miku-400 hover:text-[var(--accent)] sm:px-3"
                          >
                            {expanded ? '접기' : `+${hiddenCount}개 더 보기`}
                          </button>
                        )}
                      </div>
                    );
                  })()}
              </div>
            </li>
          ))}
          </ul>
          </ListTransition>
      <Pagination
        currentPage={effectivePage}
        totalPages={totalPages}
        onPageChange={handlePageChange}
        ariaLabel="앨범 목록 페이지 이동"
      />
    </>
  );
}
