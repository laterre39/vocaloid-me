"use client";

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { PlayBadge } from './PlayBadge';
import { TopRankOutline } from './RankBars';
import { RankChange } from './RankChange';
import type { Song } from '@/types/song';
import { isYouTubePlaceholderThumb, youTubeHqThumbUrl } from '@/lib/youtubeThumbnail';

interface SongListProps {
  song: Song;
  /** 메타 줄 오른쪽 영역 (음악 페이지의 플랫폼 버튼 등) */
  metaTrailing?: React.ReactNode;
  /** 메타 줄 왼쪽 문구 (시즌 랭킹 설명 등). 없으면 발표일을 표시한다. */
  metaText?: string | null;
  /** 1·2·3위를 썸네일 좌상단 아웃라인 숫자로 표시한다 (메인 시즌 랭킹 전용). */
  topRankAccent?: boolean;
}

function formatPublishDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * 랭킹 카드 공통 언어 (홈 랭킹 · 음악 페이지 공용).
 * 썸네일 아래 왼쪽 고정 너비 열에 큰 평면 순위 숫자(1위만 청록),
 * 오른쪽에 제목(최대 2줄) · 아티스트(최대 2줄) · 메타 한 줄.
 * 제목·아티스트 영역은 최소 높이를 2줄로 고정해 카드 높이를 일정하게 유지한다.
 */
export function SongList({ song, metaTrailing, metaText, topRankAccent = false }: SongListProps) {
  const [imageUrl, setImageUrl] = useState(song.thumbnailUrl);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageUrl(song.thumbnailUrl);
    setImageError(false);
  }, [song.thumbnailUrl]);

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    // 회색 플레이스홀더(120px)면 hqdefault로 교체한다.
    if (
      song.platformId &&
      isYouTubePlaceholderThumb(event.currentTarget) &&
      !imageUrl.includes('hqdefault.jpg')
    ) {
      setImageUrl(youTubeHqThumbUrl(song.platformId));
    }
  };

  const handleImageError = () => {
    if (song.platformId && imageUrl.includes('mqdefault.jpg')) {
      setImageUrl(`https://i.ytimg.com/vi/${song.platformId}/hqdefault.jpg`);
    } else {
      setImageError(true);
    }
  };

  const publishDate = formatPublishDate(song.publishDate);
  const hasDuration =
    Boolean(song.duration) && song.duration !== 'N/A' && song.duration !== '0:00';

  const titleColor = 'text-neutral-900 dark:text-neutral-50';
  const mutedColor = 'text-neutral-500 dark:text-neutral-400';
  const isTopRank = song.rank >= 1 && song.rank <= 3;
  const showOutline = topRankAccent && isTopRank;
  const rankColor =
    song.rank === 1 ? 'text-miku-600 dark:text-miku-400' : titleColor;

  return (
    <article className="group flex h-full flex-col">
      <a
        href={song.mainUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="relative block aspect-video w-full"
        aria-label={`${song.rank}위 ${song.title} - ${song.artist} (새 창)`}
      >
        {showOutline && <TopRankOutline rank={song.rank as 1 | 2 | 3} />}
        {/* 1·2·3위는 썸네일을 오른쪽으로 밀어 아웃라인 숫자와 겹치게 하고,
            아래쪽 경계는 다른 카드와 맞춰 카드 높이를 유지한다. */}
        <span
          className={`absolute bottom-0 right-0 block aspect-video overflow-hidden rounded-xl bg-neutral-200 dark:bg-[var(--surface)] ${
            showOutline ? 'w-[calc(100%-24px)] sm:w-[calc(100%-30px)]' : 'w-full'
          }`}
        >
        {!imageError && imageUrl ? (
          <Image
            src={imageUrl}
            alt=""
            fill
            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            onError={handleImageError}
            onLoad={handleImageLoad}
            unoptimized
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center bg-neutral-200 dark:bg-[var(--surface)]">
            <ImageOff className="h-8 w-8 text-neutral-400" aria-hidden />
          </span>
        )}

        {hasDuration && (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
            {song.duration}
          </span>
        )}

        {/* 호버 재생 아이콘 */}
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-300 group-hover:bg-black/35 group-hover:opacity-100"
        >
          <PlayBadge size="md" className="group-hover:scale-105" />
        </span>
        </span>
      </a>

      <div className="flex flex-1 gap-3 pt-3">
        {/* 순위: 고정 너비 열, 큰 평면 숫자.
            메인 1·2·3위는 아웃라인 숫자가 대신하므로 자리만 비워
            순위 변동 표시 위치를 다른 카드와 맞춘다. */}
        <span className="w-12 shrink-0 sm:w-[52px]">
          {showOutline ? (
            <span aria-hidden className="block h-[34px] sm:h-[40px]" />
          ) : (
            <span
              aria-hidden
              className={`block text-[34px] font-extrabold leading-none tabular-nums sm:text-[40px] ${rankColor}`}
            >
              {song.rank}
            </span>
          )}
          <RankChange rankChange={song.rankChange} isNewEntry={song.isNewEntry} />
        </span>

        <div className="flex min-w-0 flex-1 flex-col">
          <a
            href={song.mainUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <h3
              className={`line-clamp-2 min-h-[2.75em] break-words text-[15px] font-bold leading-snug transition-colors group-hover:text-miku-600 dark:group-hover:text-miku-400 ${titleColor}`}
              title={song.title}
            >
              {song.title}
            </h3>
          </a>
          {/* 아티스트: 최대 2줄, 넘치면 말줄임 (전체는 title 속성) */}
          <p
            className={`mt-1 line-clamp-2 min-h-[2.75em] break-words text-[13px] leading-snug ${mutedColor}`}
            title={song.artist}
          >
            {song.artist}
          </p>
          {(metaText || publishDate || metaTrailing) && (
            <div
              className={
                metaTrailing
                  ? 'mt-auto flex min-h-8 items-center gap-2 pt-1'
                  : 'mt-1.5'
              }
            >
              {(metaText || publishDate) && (
                <p
                  className={`min-w-0 truncate text-xs ${metaText ? "" : "tabular-nums"} ${mutedColor}`}
                  title={metaText ?? undefined}
                >
                  {metaText || publishDate}
                </p>
              )}
              {metaTrailing && (
                <div className="ml-auto shrink-0">{metaTrailing}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
