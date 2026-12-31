'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImageOff,
  ListMusic,
  MessageSquareQuote,
  Music,
  Play,
  Star,
  TriangleAlert,
} from 'lucide-react';
import { FaYoutube } from 'react-icons/fa';
import { characterColor } from './characterColors';
import {
  PLAYLIST_BADGE,
  PLAYLIST_CARD_SHELL,
  PLAYLIST_PILL_OUTLINE,
  PLAYLIST_PILL_PRIMARY,
  PLAYLIST_SKELETON_BLOCK,
  usePlaylistTracks,
} from './playlistShared';

interface PlaylistCardProps {
  playlistId: string;
  platform: 'youtube';
  playlistTitle: string;
  description?: string;
  creator?: string;
  featuredTrackIndices?: number[];
  /** 목록 순서 (캐릭터 컬러 점) */
  index?: number;
}

function PlaylistCardSkeleton({ id }: { id: string }) {
  return (
    <div
      id={id}
      className={`${PLAYLIST_CARD_SHELL} scroll-mt-24 overflow-hidden p-4 sm:p-6`}
      role="status"
      aria-label="플레이리스트를 불러오는 중"
    >
      <div className="-mx-4 -mt-4 grid aspect-[16/7] grid-cols-4 gap-0.5 sm:-mx-6 sm:-mt-6 sm:aspect-[32/9]" aria-hidden>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="animate-pulse bg-neutral-200 dark:bg-neutral-800" />
        ))}
      </div>
      <div className="mt-5 flex items-start justify-between gap-4" aria-hidden>
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-7 w-3/5`} />
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-8 w-24 shrink-0 rounded-full`} />
      </div>
      <div className={`${PLAYLIST_SKELETON_BLOCK} mt-3 h-4 w-1/4`} aria-hidden />
      <div className="mt-6 grid gap-6 lg:grid-cols-2" aria-hidden>
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-24 w-full rounded-2xl`} />
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-24 w-full rounded-2xl`} />
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row" aria-hidden>
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-11 flex-1 rounded-full`} />
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-11 flex-1 rounded-full`} />
      </div>
    </div>
  );
}

export default function PlaylistCard({
  playlistId,
  platform,
  playlistTitle,
  description,
  creator,
  featuredTrackIndices,
  index = 0,
}: PlaylistCardProps) {
  const { data, loading, error, retry, allTracks, featuredTracks, totalResults } =
    usePlaylistTracks(platform, playlistId, featuredTrackIndices);
  const [isExpanded, setIsExpanded] = useState(false);

  if (loading) {
    return <PlaylistCardSkeleton id={`playlist-${platform}-${playlistId}`} />;
  }

  if (error || !data) {
    return (
      <div
        id={`playlist-${platform}-${playlistId}`}
        className={`${PLAYLIST_CARD_SHELL} scroll-mt-24 px-5 py-10 text-center`}
      >
        <TriangleAlert className="mx-auto mb-2 h-7 w-7 text-miku-pink" aria-hidden />
        <p className="font-bold text-[var(--ink)]">{playlistTitle}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          플레이리스트를 불러오지 못했습니다.
        </p>
        <button
          type="button"
          onClick={retry}
          className={`${PLAYLIST_PILL_OUTLINE} mx-auto mt-4`}
        >
          다시 시도
        </button>
      </div>
    );
  }

  const PlatformIcon = FaYoutube;
  const platformName = 'YouTube';
  const iconColor = 'text-brand-youtube';
  const playlistUrl = `https://www.youtube.com/playlist?list=${playlistId}`;
  const trackListId = `playlist-tracks-${platform}-${playlistId}`;

  const mosaic = featuredTracks.slice(0, 4);
  return (
    <article
      id={`playlist-${platform}-${playlistId}`}
      className="group scroll-mt-24 overflow-hidden rounded-[1.75rem] border-[1.5px] border-[var(--line)] bg-[var(--surface)] shadow-[0_1px_2px_rgb(0_0_0/0.04),0_16px_40px_-24px_rgb(0_0_0/0.25)] transition-shadow duration-300"
    >
      {/* 대표 트랙 썸네일 가로 스트립 */}
      <div className="relative">
        <div className="grid aspect-[16/7] grid-cols-4 gap-0.5 bg-neutral-900 sm:aspect-[32/9]">
          {mosaic.length === 0 ? (
            <div className="col-span-4 flex items-center justify-center bg-neutral-800"><ImageOff className="h-10 w-10 text-neutral-500" aria-hidden /></div>
          ) : mosaic.map((item, i) => (
            <a key={`${item.id}-${i}`} href={item.url} target="_blank" rel="noopener noreferrer"
              aria-label={`${item.title} - ${item.artist} (새 창)`}
              className={`relative block overflow-hidden bg-neutral-800 ${mosaic.length === 1 ? 'col-span-4' : ''} ${mosaic.length === 2 ? 'col-span-2' : ''} ${mosaic.length === 3 && i === 0 ? 'col-span-2' : ''}`}>
              {item.thumbnail ? (
                <Image unoptimized src={item.thumbnail} alt="" fill sizes="(max-width:767px) 25vw, 18vw" className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center"><ImageOff className="h-8 w-8 text-neutral-500" aria-hidden /></span>
              )}
              {i === 0 && (
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pb-2.5 pt-10 text-white sm:px-4">
                  <span className="line-clamp-1 break-words text-sm font-bold leading-tight" title={item.title}>{item.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-white/80" title={item.artist}>{item.artist}</span>
                </span>
              )}
            </a>
          ))}
        </div>
        <a href={playlistUrl} target="_blank" rel="noopener noreferrer" aria-label={`${playlistTitle} YouTube에서 듣기 (새 창)`}
          className="absolute bottom-4 right-4 flex h-12 w-12 items-center justify-center rounded-full bg-miku-400 text-neutral-900 shadow-lg transition-transform duration-200 hover:scale-110 motion-reduce:transition-none">
          <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
        </a>
      </div>

      {/* 정보 영역: 왼쪽 제목·노트 / 오른쪽 큐레이터 픽 */}
      <div className="p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-8">
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
              <h3 className="min-w-0 flex-1 break-words text-2xl font-black leading-tight tracking-tight text-[var(--ink)]" title={playlistTitle}>{playlistTitle}</h3>
              <span className={PLAYLIST_BADGE}><Music className="h-3.5 w-3.5" aria-hidden />{totalResults} Tracks</span>
            </div>
            {creator && (
              <p className="mt-2 flex items-center gap-2 text-sm text-[var(--muted)]">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: characterColor(index) }} />
                <span className="min-w-0 break-words">Curated by <span className="font-semibold text-[var(--ink)]">{creator}</span></span>
              </p>
            )}
            {description && (
              <div className="mt-5 rounded-2xl bg-[var(--panel-soft)] p-4 sm:p-5">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-miku-600 dark:text-miku-400">
                  <MessageSquareQuote className="h-4 w-4" aria-hidden />Curator&#39;s Note
                </p>
                <p className="mt-2 break-words text-sm leading-relaxed text-[var(--ink)]">{description}</p>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 shrink-0 text-miku-500 dark:text-miku-400" aria-hidden />
              <h4 className="text-base font-bold text-[var(--ink)]">Curator&#39;s Pick</h4>
              <span className="text-sm text-[var(--muted)]">큐레이터가 엄선한 트랙</span>
            </div>
            {featuredTracks.length > 0 ? (
              <ol className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {featuredTracks.map((item, trackIndex) => (
                  <li key={`${item.id}-${trackIndex}`} className={trackIndex === 4 ? 'hidden md:block' : ''}>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="group/track flex min-h-11 items-center gap-3 px-1 py-2 transition-colors hover:bg-[var(--bg)]" aria-label={`${item.title} - ${item.artist} (새 창)`}>
                      <span className="w-6 shrink-0 text-center text-sm font-black tabular-nums text-miku-600 dark:text-miku-400">{trackIndex + 1}</span>
                      <span className="relative hidden h-9 w-16 shrink-0 overflow-hidden rounded-md bg-neutral-200 dark:bg-neutral-800 sm:block">
                        {item.thumbnail ? <Image unoptimized src={item.thumbnail} alt="" fill sizes="4rem" className="object-cover" /> : <span className="absolute inset-0 flex items-center justify-center"><ImageOff className="h-4 w-4 text-neutral-400" aria-hidden /></span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--ink)]" title={item.title}>{item.title}</span>
                        <span className="block truncate text-xs text-[var(--muted)]" title={item.artist}>{item.artist}</span>
                      </span>
                      <Play className="h-4 w-4 shrink-0 text-[var(--muted)] transition-colors group-hover/track:text-miku-600 dark:group-hover/track:text-miku-400" aria-hidden />
                    </a>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 rounded-2xl border-[1.5px] border-dashed border-[var(--line)] px-4 py-8 text-center text-sm text-[var(--muted)]">표시할 트랙이 없습니다.</p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a href={playlistUrl} target="_blank" rel="noopener noreferrer" className={`${PLAYLIST_PILL_PRIMARY} flex-1`}>
            <PlatformIcon className={`h-5 w-5 ${iconColor}`} aria-hidden />{platformName}에서 보기<ExternalLink className="h-4 w-4 opacity-70" aria-hidden />
          </a>
          <button type="button" onClick={() => setIsExpanded((value) => !value)} aria-expanded={isExpanded} aria-controls={trackListId} className={`${PLAYLIST_PILL_OUTLINE} flex-1`}>
            <ListMusic className="h-5 w-5 text-miku-600 dark:text-miku-400" aria-hidden />
            {isExpanded ? '트랙 리스트 숨기기' : '모든 트랙 보기'}
            {isExpanded ? <ChevronUp className="h-4 w-4 text-[var(--muted)]" aria-hidden /> : <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden />}
          </button>
        </div>
      </div>

      <div id={trackListId} inert={!isExpanded} aria-hidden={!isExpanded}
        className={`grid transition-[grid-template-rows] duration-500 ease-in-out motion-reduce:transition-none ${isExpanded ? '[grid-template-rows:1fr]' : '[grid-template-rows:0fr]'}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="mx-5 mb-5 max-h-[600px] overflow-y-auto border-t border-[var(--line)] pt-3 pr-1 sm:mx-6 sm:mb-6">
            <ul className="space-y-1 pb-2">
              {allTracks.map((item, trackIndex) => (
                <li key={`${item.id}-${trackIndex}`}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="group/track flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--bg)]">
                    <span className="w-8 shrink-0 text-center text-sm font-bold tabular-nums text-[var(--muted)] group-hover/track:text-miku-600 dark:group-hover/track:text-miku-400">{trackIndex + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[var(--ink)]" title={item.title}>{item.title}</span>
                      <span className="block truncate text-xs text-[var(--muted)]" title={item.artist}>{item.artist}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </article>
  );
}
