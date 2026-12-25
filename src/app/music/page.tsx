"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { SongCard } from '@/components/SongCard';
import Pagination from '@/components/Pagination';
import { PageHeader } from '@/components/PageHeader';
import type { Song } from '@/types/song';
import { fetchRankingWithRetry } from '@/lib/rankingFetch';
import {
    transformRankingSongs,
    type RankingSourceSong,
} from '@/lib/rankingTransform';
import {
    parsePageParam,
    useUrlChangeEffect,
    useUrlParamsSync,
} from '@/hooks/useUrlListState';
import { ListTransition } from '@/components/motion';
import { classicSongToSong } from '@/components/ClassicRanking';
import { classicPeriodLabel } from '@/lib/classicPeriod';
import type {
    ClassicRankingPeriod,
    ClassicSong,
} from '@/services/classicService';

type MusicTab = 'new' | 'classic';

const MOBILE_PAGE_SIZE = 10;
const DEFAULT_PAGE_SIZE = 12;
const TOP_LIMIT = 50;

/**
 * 반응형 열 수 (CSS 미디어쿼리):
 * - 모바일(<640px): 1열
 * - 태블릿/터치(640–1400px, pointer:coarse): 2열
 * - 마우스 PC(1024px+, pointer:fine): 3열
 * - 1400px 초과 대형 화면: 3열
 * globals.css를 건드리지 않기 위해 페이지 전용 스타일로 둔다.
 */
const MUSIC_GRID_CSS = `
.music-song-grid {
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  column-gap: 1.5rem;
  row-gap: 1.5rem;
}
/* 카드 박스 없이 상단 구분선으로 곡을 나눈다. 첫 행은 제목 영역과 겹치지 않게 선을 뺀다. */
.music-song-grid > * {
  border-top: 1px solid var(--line);
  padding-top: 1.5rem;
}
.music-song-grid > *:first-child {
  border-top: 0;
  padding-top: 0;
}
@media (min-width: 640px) {
  .music-song-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .music-song-grid > *:nth-child(-n + 2) {
    border-top: 0;
    padding-top: 0;
  }
}
@media (min-width: 1024px) and (pointer: fine) {
  .music-song-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .music-song-grid > *:nth-child(-n + 3) {
    border-top: 0;
    padding-top: 0;
  }
}
@media (min-width: 1401px) {
  .music-song-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .music-song-grid > *:nth-child(-n + 3) {
    border-top: 0;
    padding-top: 0;
  }
}
`;

function MusicSkeleton({ count }: { count: number }) {
    return (
        <div
            className="music-song-grid"
            role="status"
            aria-label="랭킹을 불러오는 중"
        >
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} aria-hidden>
                    <div className="aspect-video w-full animate-pulse rounded-xl bg-[var(--surface)]" />
                    <div className="flex gap-3 pt-3">
                        <div className="h-[34px] w-12 shrink-0 animate-pulse rounded bg-[var(--surface)] sm:h-10 sm:w-[52px]" />
                        <div className="min-w-0 flex-1">
                            <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--surface)]" />
                            <div className="mt-2 h-3.5 w-1/2 animate-pulse rounded bg-[var(--surface)]" />
                            <div className="mt-1 flex min-h-8 items-center justify-between gap-2 pt-1">
                                <div className="h-3 w-16 animate-pulse rounded bg-[var(--surface)]" />
                                <div className="flex shrink-0 gap-2">
                                    <div className="h-8 w-8 animate-pulse rounded-full bg-[var(--surface)]" />
                                    <div className="h-8 w-8 animate-pulse rounded-full bg-[var(--surface)]" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

function MusicContent() {
    const [songs, setSongs] = useState<Song[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [classicPeriods, setClassicPeriods] = useState<ClassicRankingPeriod[]>([]);
    const [classicLoading, setClassicLoading] = useState(false);
    const [classicError, setClassicError] = useState(false);
    const classicAttemptedRef = useRef(false);
    const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
    const [tab, setTab] = useState<MusicTab>(() =>
        initialParams.get('tab') === 'classic' ? 'classic' : 'new',
    );
    const [classicPeriodKeyState, setClassicPeriodKeyState] = useState<string | null>(
        () => initialParams.get('period'),
    );
    const [currentPage, setCurrentPage] = useState(() =>
        parsePageParam(initialParams.get('page')),
    );
    useUrlChangeEffect(onUrlChange, (params) => {
        const page = parsePageParam(params.get('page'));
        currentPageRef.current = page;
        setCurrentPage(page);
        setTab(params.get('tab') === 'classic' ? 'classic' : 'new');
        setClassicPeriodKeyState(params.get('period'));
    });
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const mainRef = useRef<HTMLDivElement>(null);
    const pageSizeRef = useRef(DEFAULT_PAGE_SIZE);
    const currentPageRef = useRef(parsePageParam(initialParams.get('page')));

    const fetchSongs = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const data = await fetchRankingWithRetry();
            setSongs(
                transformRankingSongs(
                    (data.items ?? []) as RankingSourceSong[],
                    TOP_LIMIT,
                    { preferSpotify: true },
                ).map((song) => ({ ...song, artist: song.artistLine })),
            );
        } catch (err) {
            console.error('Failed to fetch VocaDB songs:', err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSongs();
    }, [fetchSongs]);

    const fetchClassics = useCallback(async () => {
        classicAttemptedRef.current = true;
        setClassicLoading(true);
        setClassicError(false);
        try {
            const response = await fetch('/api/classic-rankings');
            if (!response.ok) throw new Error(`classic-rankings ${response.status}`);
            const data = (await response.json()) as {
                periods?: ClassicRankingPeriod[];
            };
            setClassicPeriods(data.periods ?? []);
        } catch (err) {
            console.error('Failed to fetch classic rankings:', err);
            setClassicError(true);
        } finally {
            setClassicLoading(false);
        }
    }, []);

    // 시즌 탭에 처음 들어갈 때만 조회한다.
    useEffect(() => {
        if (tab === 'classic' && !classicAttemptedRef.current && !classicLoading) {
            fetchClassics();
        }
    }, [tab, classicLoading, fetchClassics]);

    const selectedClassicPeriod =
        classicPeriods.find((period) => period.key === classicPeriodKeyState) ??
        classicPeriods.find((period) => period.isFeatured) ??
        classicPeriods[0] ??
        null;
    const classicSongs: ClassicSong[] = selectedClassicPeriod?.songs ?? [];
    const displaySongs: Song[] =
        tab === 'classic' ? classicSongs.map(classicSongToSong) : songs;
    const isLoading = tab === 'classic' ? classicLoading || !classicAttemptedRef.current : loading;
    const isError = tab === 'classic' ? classicError : error;

    // 페이지 크기: 모바일(<640px) 10곡, 그 외 12곡.
    // 640 경계를 넘으면 현재 페이지 첫 곡(앵커)이 포함되는 페이지로 재계산한다.
    useEffect(() => {
        const media = window.matchMedia('(max-width: 639px)');
        const applyPageSize = (isMobile: boolean, isInitial: boolean) => {
            const nextSize = isMobile ? MOBILE_PAGE_SIZE : DEFAULT_PAGE_SIZE;
            const prevSize = pageSizeRef.current;
            if (nextSize === prevSize) return;
            pageSizeRef.current = nextSize;
            setPageSize(nextSize);
            if (!isInitial) {
                const anchorIndex = (currentPageRef.current - 1) * prevSize;
                const nextPage = Math.floor(anchorIndex / nextSize) + 1;
                currentPageRef.current = nextPage;
                setCurrentPage(nextPage);
            }
        };
        applyPageSize(media.matches, true);
        const handleChange = (event: MediaQueryListEvent) => {
            applyPageSize(event.matches, false);
        };
        media.addEventListener('change', handleChange);
        return () => media.removeEventListener('change', handleChange);
    }, []);

    const totalPages = Math.max(1, Math.ceil(displaySongs.length / pageSize));
    const effectivePage = Math.min(currentPage, totalPages);

    // 데이터/페이지 크기 변화로 현재 페이지가 범위를 벗어나면 보정하고
    // URL도 맞춘다. 로딩·오류 상태에서는 songs가 비어 totalPages가 1이라
    // ?page=N 새로고침이 1페이지로 리셋되므로 클램프하지 않는다.
    useEffect(() => {
        if (isLoading || isError) return;
        if (currentPage > totalPages) {
            currentPageRef.current = totalPages;
            setCurrentPage(totalPages);
            updateParams(
                { page: totalPages <= 1 ? null : String(totalPages) },
                'replace',
            );
        }
    }, [currentPage, totalPages, isLoading, isError, updateParams]);

    const paginatedSongs = displaySongs.slice(
        (effectivePage - 1) * pageSize,
        effectivePage * pageSize,
    );

    const handleTabChange = (nextTab: MusicTab) => {
        if (nextTab === tab) return;
        setTab(nextTab);
        currentPageRef.current = 1;
        setCurrentPage(1);
        updateParams(
            { tab: nextTab === 'classic' ? 'classic' : null, page: null },
            'push',
            { clearHash: true },
        );
    };

    const handleClassicPeriodChange = (period: ClassicRankingPeriod) => {
        setClassicPeriodKeyState(period.key);
        currentPageRef.current = 1;
        setCurrentPage(1);
        updateParams({ period: period.key, page: null }, 'push', {
            clearHash: true,
        });
    };

    const handlePageChange = (page: number) => {
        const nextPage = Math.min(Math.max(page, 1), totalPages);
        currentPageRef.current = nextPage;
        setCurrentPage(nextPage);
        updateParams(
            { page: nextPage <= 1 ? null : String(nextPage) },
            'push',
            { clearHash: true },
        );
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        mainRef.current?.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'start',
        });
    };

    return (
        <div ref={mainRef} className="scroll-mt-24">
            <style>{MUSIC_GRID_CSS}</style>

            <PageHeader
                word="MUSIC"
                title="보컬로이드 음악 랭킹"
                description="최근 3개월 신곡 랭킹과 연도·상하반기별 시즌 랭킹을 확인하세요."
            />

            <div className="mb-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="랭킹 종류">
                {(
                    [
                        { value: 'new', label: '신곡 랭킹' },
                        { value: 'classic', label: '시즌 랭킹' },
                    ] as Array<{ value: MusicTab; label: string }>
                ).map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={tab === item.value}
                        onClick={() => handleTabChange(item.value)}
                        className={`min-h-11 rounded-full border-[1.5px] px-5 py-2 text-sm font-bold transition-colors ${
                            tab === item.value
                                ? 'border-miku-400 bg-miku-400 text-neutral-900'
                                : 'border-[var(--line)] text-[var(--muted)] hover:border-miku-400 hover:text-miku-600 dark:hover:text-miku-400'
                        }`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            {tab === 'classic' && classicPeriods.length > 0 && (
                <div className="mb-8 flex flex-wrap gap-2" aria-label="시즌 랭킹 기간 선택">
                    {classicPeriods.map((period) => {
                        const active = selectedClassicPeriod?.key === period.key;
                        return (
                            <button
                                key={period.key}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleClassicPeriodChange(period)}
                                className={`min-h-10 rounded-full border-[1.5px] px-4 py-1.5 text-[13px] font-semibold transition-colors ${
                                    active
                                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                                        : 'border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                                }`}
                            >
                                {classicPeriodLabel(period)}
                                {period.isFeatured ? ' · 메인' : ''}
                            </button>
                        );
                    })}
                </div>
            )}

            {isLoading ? (
                <MusicSkeleton count={pageSize} />
            ) : isError ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed border-[var(--line)] px-4 py-10 text-center">
                    <TriangleAlert className="mb-2 h-7 w-7 text-miku-pink" aria-hidden />
                    <p className="font-bold text-[var(--ink)]">랭킹을 불러오지 못했습니다</p>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                        {tab === 'classic'
                            ? '시즌 랭킹 조회가 지연되고 있어요. 잠시 후 다시 시도해주세요.'
                            : 'VocaDB 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요.'}
                    </p>
                    <button
                        type="button"
                        onClick={tab === 'classic' ? fetchClassics : fetchSongs}
                        className="mt-4 min-h-11 rounded-full border-[1.5px] border-miku-400 px-5 py-2 text-sm font-bold text-miku-600 transition-colors hover:bg-miku-400 hover:text-neutral-900 dark:text-miku-400"
                    >
                        다시 시도
                    </button>
                </div>
            ) : displaySongs.length === 0 ? (
                <p className="rounded-2xl border-[1.5px] border-dashed border-[var(--line)] px-4 py-16 text-center text-sm text-[var(--muted)]">
                    {tab === 'classic'
                        ? '아직 등록된 시즌 랭킹이 없습니다.'
                        : '표시할 랭킹 곡이 없습니다.'}
                </p>
            ) : (
                <>
                    <ListTransition
                        transitionKey={`${tab}-${selectedClassicPeriod?.key ?? ''}-${effectivePage}`}
                        className="music-song-grid"
                    >
                        {paginatedSongs.map((song, index) => (
                            <SongCard
                                key={`${tab}-${song.rank}-${song.platformId}`}
                                song={song}
                                metaText={
                                    tab === 'classic'
                                        ? classicSongs[
                                              (effectivePage - 1) * pageSize + index
                                          ]?.comment
                                        : undefined
                                }
                            />
                        ))}
                    </ListTransition>
                    <Pagination
                        currentPage={effectivePage}
                        totalPages={totalPages}
                        onPageChange={handlePageChange}
                        ariaLabel="음악 랭킹 페이지 이동"
                    />
                </>
            )}
        </div>
    );
}

export default function MusicPage() {
    return (
        <Suspense>
            <MusicContent />
        </Suspense>
    );
}
