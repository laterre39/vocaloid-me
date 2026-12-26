'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ExternalLink } from 'lucide-react';
import Pagination from '@/components/Pagination';
import { ListTransition } from '@/components/motion';
import type { CuratedAlbum } from '@/services/albumService';
import { formatProducerLine } from '@/lib/albumArtist';
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from '@/hooks/useUrlListState';


const ITEMS_PER_PAGE = 10;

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

function trackLengthLabel(seconds: number | null): string {
  if (!seconds || seconds <= 0) return '';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return ` · ${minutes}:${String(rest).padStart(2, '0')}`;
}

/**
 * 앨범 목록 (페이지당 10개).
 * 추천 쇼케이스 앵커(#album-{vocadbId})가 다른 페이지의 앨범을 가리키면
 * 해당 페이지로 전환한 뒤 그 앨범 위치로 스크롤한다.
 */
export function AlbumListClient({ albums }: { albums: CuratedAlbum[] }) {
  const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
  const [currentPage, setCurrentPage] = useState(() =>
    parsePageParam(initialParams.get('page')),
  );
  useUrlChangeEffect(onUrlChange, (params) =>
    setCurrentPage(parsePageParam(params.get('page'))),
  );
  const listTopRef = useRef<HTMLDivElement>(null);
  const pendingScrollIdRef = useRef<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(albums.length / ITEMS_PER_PAGE));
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
  const paginatedAlbums = albums.slice(
    (effectivePage - 1) * ITEMS_PER_PAGE,
    effectivePage * ITEMS_PER_PAGE,
  );

  const goToAlbum = useCallback(
    (vocadbId: number, mode: 'push' | 'replace' = 'replace') => {
      const index = albums.findIndex((album) => album.vocadbId === vocadbId);
      if (index < 0) return false;
      const targetPage = Math.floor(index / ITEMS_PER_PAGE) + 1;
      const elementId = `album-${vocadbId}`;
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
    [albums, effectivePage, updateParams],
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
      const match = window.location.hash.match(/^#album-(\d+)$/);
      if (match) goToAlbumRef.current(Number(match[1]));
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
      const match = anchor.getAttribute('href')?.match(/^#album-(\d+)$/);
      if (!match) return;
      if (goToAlbum(Number(match[1]), 'push')) {
        event.preventDefault();
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [goToAlbum]);

  const handlePageChange = (page: number) => {
    const nextPage = Math.min(Math.max(page, 1), totalPages);
    setCurrentPage(nextPage);
    // 수동 이동 후에는 해시 딥링크가 남아 ?page=와 충돌하지 않게 지운다.
    updateParams(
      { page: nextPage <= 1 ? null : String(nextPage) },
      'push',
      { clearHash: true },
    );
    listTopRef.current?.scrollIntoView();
  };

  return (
    <>
          <div ref={listTopRef} className="mb-2 flex scroll-mt-24 items-center gap-2.5 border-t border-[var(--line)] pt-10">
            <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)]">
              앨범 목록
            </h2>
            <span className="inline-flex items-center rounded-full bg-[var(--mint-band)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent)]">
              총 {albums.length}장
            </span>
          </div>
          <ListTransition transitionKey={effectivePage}>
          <ul>
          {paginatedAlbums.map((album) => (
            <li
              key={album.id}
              id={`album-${album.vocadbId}`}
              className="grid scroll-mt-24 grid-cols-[96px_minmax(0,1fr)] gap-4 border-t border-[var(--line)] py-6 first:border-t-0 first:pt-0 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-6"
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
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)] sm:text-xl">
                  {album.name}
                </h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {album.artistString}
                  {releaseLabel(album) ? ` · ${releaseLabel(album)}` : ''}
                </p>
                {album.producers.length > 1 &&
                  formatProducerLine(album.producers) !==
                    album.artistString && (
                    <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                      참여 프로듀서 {formatProducerLine(album.producers)}
                    </p>
                  )}
                {album.comment && (
                  <p className="mt-3 max-w-2xl text-sm leading-[1.75] break-keep text-[var(--ink)]">
                    {album.comment}
                  </p>
                )}
                {album.tracks.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[13px] font-bold text-[var(--ink)]">
                      추천 트랙
                    </span>
                    {album.tracks.map((track, index) => (
                      <span
                        key={`${track.name}-${index}`}
                        className="inline-flex items-center rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-bold text-[var(--muted)]"
                      >
                        {index + 1}. {track.name}
                        {trackLengthLabel(track.lengthSeconds)}
                      </span>
                    ))}
                  </div>
                )}
                {album.purchaseLinks.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="mr-1 text-[13px] font-bold text-[var(--ink)]">
                      구매·스트리밍
                    </span>
                    {album.purchaseLinks.map((link, index) => (
                      <a
                        key={`${link.description}-${index}`}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${album.name} ${link.description} 구매·스트리밍 (새 창)`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--mint-chip)] px-3 text-[13px] font-bold text-[var(--accent)] transition-colors hover:underline"
                      >
                        {link.description}
                        <ExternalLink size={13} aria-hidden />
                      </a>
                    ))}
                  </div>
                )}
                {album.links.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {album.links.map((link, index) => (
                      <a
                        key={`${link.description}-${index}`}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${album.name} ${link.description} (새 창)`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] px-3 text-[13px] font-bold text-[var(--ink)] transition-colors hover:border-miku-400 hover:text-[var(--accent)]"
                      >
                        {link.description}
                        <ExternalLink size={13} aria-hidden />
                      </a>
                    ))}
                  </div>
                )}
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
