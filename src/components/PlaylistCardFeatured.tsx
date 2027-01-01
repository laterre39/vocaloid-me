'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, ImageOff, ListMusic, MessageSquareQuote, Music, TriangleAlert } from 'lucide-react';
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

const AUTO_ADVANCE_MS = 4000;
const STAGGER_MS = 1300;

interface PlaylistCardFeaturedProps {
  playlistId: string;
  platform: 'youtube';
  playlistTitle: string;
  description?: string;
  creator?: string;
  featuredTrackIndices?: number[];
  /** 추천 카드 순서 (자동 전환 시차 · 캐릭터 컬러 점) */
  index?: number;
}

function FeaturedSkeleton() {
  return (
    <div
      className={`${PLAYLIST_CARD_SHELL} mx-auto flex h-full w-full max-w-[28rem] flex-col gap-4 p-4 min-[560px]:max-w-none min-[560px]:flex-row min-[560px]:gap-5 min-[560px]:p-5 lg:flex-col lg:gap-4`}
      role="status"
      aria-label="추천 플레이리스트를 불러오는 중"
    >
      <div className="aspect-video w-full shrink-0 animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-800 min-[560px]:w-[40%] min-[560px]:max-w-[19rem] min-[560px]:self-start lg:w-full lg:max-w-none" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col" aria-hidden>
        <div className={`${PLAYLIST_SKELETON_BLOCK} h-6 w-3/4`} />
        <div className={`${PLAYLIST_SKELETON_BLOCK} mt-3 h-4 w-1/3`} />
        <div className={`${PLAYLIST_SKELETON_BLOCK} mt-5 h-16 w-full rounded-2xl`} />
        <div className={`${PLAYLIST_SKELETON_BLOCK} mt-5 h-11 w-full rounded-full`} />
      </div>
    </div>
  );
}

export default function PlaylistCardFeatured({
  playlistId,
  platform,
  playlistTitle,
  description,
  creator,
  featuredTrackIndices,
  index = 0,
}: PlaylistCardFeaturedProps) {
  const { data, loading, error, retry, allTracks, featuredTracks, totalResults } = usePlaylistTracks(
    platform,
    playlistId,
    featuredTrackIndices,
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovering, setIsHovering] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isDocumentHidden, setIsDocumentHidden] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [timerResetKey, setTimerResetKey] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const hasAdvancedRef = useRef(false);

  const trackCount = featuredTracks.length;
  const safeActiveIndex = trackCount > 0 ? activeIndex % trackCount : 0;

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(media.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentHidden(document.hidden);
      // 탭을 떠난 사이 포인터가 카드 밖으로 이동해도 pointerleave가
      // 오지 않을 수 있어 호버 일시정지가 남지 않게 한다.
      if (document.hidden) setIsHovering(false);
    };
    const clearHover = () => setIsHovering(false);
    handleVisibilityChange();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    // 스크롤로 카드가 커서 아래를 오가도 실제 포인터 이동이 없으면
    // 호버로 보지 않는다. 이동하면 pointermove가 다시 켠다.
    window.addEventListener('scroll', clearHover, { passive: true });
    window.addEventListener('blur', clearHover);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('scroll', clearHover);
      window.removeEventListener('blur', clearHover);
    };
  }, []);

  // 카드별 독립 자동 전환: 4초 간격, 첫 전환만 카드 순서만큼 시차.
  // 호버/포커스 중인 카드만 멈추고, 수동 전환 시 타이머가 리셋된다.
  const isPaused = isHovering || isFocused || isDocumentHidden;
  useEffect(() => {
    if (trackCount <= 1 || isPaused || prefersReducedMotion) return;
    const delay = hasAdvancedRef.current
      ? AUTO_ADVANCE_MS
      : AUTO_ADVANCE_MS + index * STAGGER_MS;
    const timer = setTimeout(() => {
      hasAdvancedRef.current = true;
      setActiveIndex((value) => (value + 1) % trackCount);
    }, delay);
    return () => clearTimeout(timer);
  }, [trackCount, isPaused, prefersReducedMotion, index, activeIndex, timerResetKey]);

  const moveSlide = (direction: 1 | -1) => {
    if (trackCount <= 1) return;
    hasAdvancedRef.current = true;
    setActiveIndex((value) => (value + direction + trackCount) % trackCount);
    setTimerResetKey((value) => value + 1);
  };

  if (loading) return <FeaturedSkeleton />;

  if (error || !data) {
    return (
      <div
        className={`${PLAYLIST_CARD_SHELL} mx-auto flex h-full w-full max-w-[28rem] flex-col items-center justify-center px-5 py-10 text-center min-[560px]:max-w-none`}
      >
        <TriangleAlert className="mb-2 h-7 w-7 text-miku-pink" aria-hidden />
        <p className="font-bold text-[var(--ink)]">{playlistTitle}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          플레이리스트를 불러오지 못했습니다.
        </p>
        <button
          type="button"
          onClick={retry}
          className={`${PLAYLIST_PILL_OUTLINE} mt-4`}
        >
          다시 시도
        </button>
      </div>
    );
  }


  const arrowClassName =
    'absolute top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] transition-transform duration-200 hover:scale-125 focus-visible:scale-125 motion-reduce:transition-none';

  return (
    <article
      id={`playlist-${platform}-${playlistId}`}
      className={`${PLAYLIST_CARD_SHELL} mx-auto flex h-full w-full max-w-[28rem] scroll-mt-24 flex-col gap-4 p-4 transition-shadow duration-300 min-[560px]:max-w-none min-[560px]:flex-row min-[560px]:gap-5 min-[560px]:p-5 lg:flex-col lg:gap-4`}
      // mouseenter로 켜면 스크롤·팝업 닫힘으로 카드가 커서 아래 드러날 때와
      // 터치 탭의 합성 마우스 이벤트까지 호버로 잡혀, mouseleave가 오지
      // 않으면 자동 전환이 영원히 멈춘다. 실제 포인터 이동으로만 켠다.
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
          setIsHovering(true);
        }
      }}
      onPointerLeave={() => setIsHovering(false)}
      onFocus={(event) => {
        // 키보드 포커스일 때만 멈춘다 (마우스 클릭 후 자동 전환이 막히지 않게)
        setIsFocused((event.target as HTMLElement).matches(':focus-visible'));
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setIsFocused(false);
        }
      }}
    >
      {/* 대표 트랙 페이드 슬라이더 (16:9, 태블릿 가로 카드에서 폭 상한) */}
      <div
        className="relative aspect-video w-full shrink-0 overflow-hidden rounded-2xl bg-neutral-200 dark:bg-neutral-800 min-[560px]:w-[40%] min-[560px]:max-w-[19rem] min-[560px]:self-start lg:w-full lg:max-w-none"
        role="group"
        aria-roledescription="carousel"
        aria-label={`${playlistTitle} 대표 트랙`}
      >
        {featuredTracks.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <ImageOff className="h-10 w-10 text-neutral-400" aria-hidden />
          </div>
        ) : (
          featuredTracks.map((item, slideIndex) => {
            const isActive = slideIndex === safeActiveIndex;
            return (
              <a
                key={`${item.id}-${slideIndex}`}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={isActive ? 0 : -1}
                aria-hidden={!isActive}
                aria-label={`${slideIndex + 1} / ${trackCount}: ${item.title} - ${item.artist} (새 창)`}
                className={`absolute inset-0 block transition-opacity duration-700 motion-reduce:transition-none ${
                  isActive ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
                }`}
              >
                {item.thumbnail ? (
                  <Image
                    unoptimized
                    src={item.thumbnail}
                    alt=""
                    fill
                    sizes="(max-width: 559px) 100vw, (max-width: 1023px) 40vw, 33vw"
                    className="object-cover"
                  />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center bg-neutral-800">
                    <ImageOff className="h-10 w-10 text-neutral-500" aria-hidden />
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3 pt-10 text-white">
                  <span className="line-clamp-2 break-words text-sm font-bold leading-tight" title={item.title}>
                    {item.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-white/80" title={item.artist}>
                    {item.artist}
                  </span>
                </span>
              </a>
            );
          })
        )}

        {trackCount > 1 && (
          <>
            <span aria-hidden className="pointer-events-none absolute right-3 top-3 z-20 flex items-center gap-1.5">
              {featuredTracks.map((item, slideIndex) => (
                <span
                  key={`${item.id}-dot-${slideIndex}`}
                  className={`h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                    slideIndex === safeActiveIndex ? 'w-5 bg-miku-400' : 'w-1.5 bg-white/60'
                  }`}
                />
              ))}
            </span>
            <button
              type="button"
              onClick={() => moveSlide(-1)}
              aria-label={`${playlistTitle} 이전 대표 트랙`}
              className={`${arrowClassName} left-1`}
            >
              <ChevronLeft className="h-9 w-9" strokeWidth={2.5} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => moveSlide(1)}
              aria-label={`${playlistTitle} 다음 대표 트랙`}
              className={`${arrowClassName} right-1`}
            >
              <ChevronRight className="h-9 w-9" strokeWidth={2.5} aria-hidden />
            </button>
          </>
        )}
      </div>

      {/* 정보 영역: 추천 영역에서 완결 (목록으로 이동하지 않음) */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <h3
            className="min-w-0 flex-1 line-clamp-2 break-words text-lg font-bold leading-snug text-[var(--ink)]"
            title={playlistTitle}
          >
            {playlistTitle}
          </h3>
          <span className={PLAYLIST_BADGE}>
            <Music className="h-3.5 w-3.5" aria-hidden />
            {totalResults} Tracks
          </span>
        </div>
        {creator && (
          <p className="mt-2 flex items-center gap-2 text-sm text-[var(--muted)]">
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: characterColor(index) }}
            />
            <span className="min-w-0 break-words">
              Curated by <span className="font-semibold text-[var(--ink)]">{creator}</span>
            </span>
          </p>
        )}
        {description && (
          <div className="mt-4 rounded-2xl border-[1.5px] border-[var(--line)] bg-[var(--bg)] p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-miku-600 dark:text-miku-400">
              <MessageSquareQuote className="h-4 w-4" aria-hidden />
              Curator&#39;s Note
            </p>
            <p className="mt-2 line-clamp-3 break-words text-sm leading-relaxed text-[var(--ink)] min-[560px]:line-clamp-2 lg:line-clamp-3">
              {description}
            </p>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-3 pt-5 min-[560px]:flex-row lg:flex-col">
          <a
            href={`https://www.youtube.com/playlist?list=${playlistId}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${PLAYLIST_PILL_PRIMARY} w-full min-[560px]:flex-1 lg:flex-none`}
          >
            <FaYoutube className="h-5 w-5 text-brand-youtube" aria-hidden />
            YouTube에서 보기
            <ExternalLink className="h-4 w-4 opacity-70" aria-hidden />
          </a>
          <button
            type="button"
            onClick={() => setIsExpanded((value) => !value)}
            aria-expanded={isExpanded}
            aria-controls={`playlist-tracks-${platform}-${playlistId}`}
            className={`${PLAYLIST_PILL_OUTLINE} w-full min-[560px]:flex-1 lg:flex-none`}
          >
            <ListMusic className="h-5 w-5 text-miku-600 dark:text-miku-400" aria-hidden />
            {isExpanded ? '트랙 리스트 숨기기' : '모든 트랙 보기'}
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 text-[var(--muted)]" aria-hidden />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden />
            )}
          </button>
        </div>

        <div
          id={`playlist-tracks-${platform}-${playlistId}`}
          inert={!isExpanded}
          aria-hidden={!isExpanded}
          className={`grid transition-[grid-template-rows] duration-500 ease-in-out motion-reduce:transition-none ${
            isExpanded ? '[grid-template-rows:1fr]' : '[grid-template-rows:0fr]'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="mt-5 max-h-[420px] overflow-y-auto border-t border-[var(--line)] pt-3 pr-1">
              <ul className="space-y-1 pb-2">
                {allTracks.map((item, trackIndex) => (
                  <li key={`${item.id}-${trackIndex}`}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group/track flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--bg)]"
                    >
                      <span className="w-8 shrink-0 text-center text-sm font-bold tabular-nums text-[var(--muted)] group-hover/track:text-miku-600 dark:group-hover/track:text-miku-400">
                        {trackIndex + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--ink)]" title={item.title}>
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-[var(--muted)]" title={item.artist}>
                          {item.artist}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
