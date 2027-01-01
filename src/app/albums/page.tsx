import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createPageMetadata } from '@/lib/seo';
import Image from 'next/image';
import { PageHeader } from '@/components/PageHeader';
import { getVocaAlbums } from '@/services/albumService';
import { AlbumListClient } from '@/components/AlbumListClient';
import { withFallback } from '@/lib/safeData';

// VocaDB Cloudflare가 미국 리전 함수 IP에 403 챌린지를 걸어 앨범이 비는 문제 방지 (랭킹 API와 동일).
export const preferredRegion = 'icn1';

export const metadata: Metadata = createPageMetadata({
  path: '/albums',
  title: '앨범',
  description:
    '엄선한 보컬로이드 추천 앨범과 앨범 목록을 소개합니다. 대표 트랙과 듣기 링크를 확인하세요.',
  keywords: ['보컬로이드 앨범', '보컬로이드 앨범 추천', '하츠네 미쿠 앨범', '보카로 앨범'],
});

export default async function AlbumsPage() {
  // VocaDB 장애 시에도 빈 상태로 렌더링해 빌드·페이지가 죽지 않게 한다.
  const albums = await withFallback('앨범 목록', getVocaAlbums(), []);
  // 추천 쇼케이스는 어드민에서 조정한 추천 순서, 전체 목록은 최신순·오래된순 토글.
  const featured = albums
    .filter((album) => album.isFeatured)
    .sort((a, b) => a.order - b.order || b.id - a.id)
    .slice(0, 5);
  const listAlbums = albums;

  return (
    <div>
      <PageHeader
        word="ALBUMS"
        title="보컬로이드 앨범"
        description="추천 앨범부터 명반까지, 보컬로이드 앨범을 만나보세요."
      />

      {featured.length > 0 && (
        <section aria-label="추천 앨범" className="mb-10 sm:mb-12">
          <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)]">
            <span
              className="block text-[11px] font-black uppercase tracking-[0.18em] text-[var(--accent)]"
              aria-hidden
            >
              Featured
            </span>
            <span className="mt-1 block">추천 앨범</span>
          </h2>
          {/* 폴드 펼침(~600px)·아이패드 세로(768~834px)에서도 1번 커버가
              갑자기 줄거나 480px로 가운데 뜨지 않게 560px부터 2열로 이어진다.
              왼쪽 열을 오른쪽보다 살짝 넓게 잡아야 큰 커버+설명 높이와
              작은 커버 2행 높이가 맞는다. 고정 비율이 아니라 50% 기준
              오프셋이라 너비가 바뀌어도 텍스트 높이만큼의 차이가 유지된다. */}
          <div className="mt-4 grid gap-4 min-[560px]:grid-cols-[minmax(0,calc(50%-2rem))_minmax(0,calc(50%+1rem))] sm:mt-6 sm:gap-5 sm:grid-cols-[minmax(0,calc(50%-2rem))_minmax(0,calc(50%+0.75rem))]">
            {featured[0] && (
              <a
                href={`#${featured[0].anchorId}`}
                className="group mx-auto flex w-full max-w-[480px] flex-col min-[560px]:max-w-none"
              >
                {featured[0].coverUrl ? (
                  <Image
                    unoptimized
                    src={featured[0].coverUrl}
                    alt={`${featured[0].name} 커버`}
                    width={720}
                    height={720}
                    className="aspect-square w-full rounded-2xl object-cover ring-[1.5px] ring-black/10 transition-transform duration-200 group-hover:-translate-y-1 dark:ring-white/10"
                  />
                ) : (
                  <div aria-hidden className="flex aspect-square w-full items-center justify-center rounded-2xl bg-[var(--mint-band)] text-5xl font-black text-[var(--accent)]">
                    ♪
                  </div>
                )}
                <span className="mt-3 line-clamp-2 block text-lg leading-snug font-extrabold tracking-tight break-keep text-[var(--ink)] sm:mt-3.5 sm:text-xl lg:truncate">
                  {featured[0].name}
                </span>
                <span className="mt-1 block truncate text-sm leading-5 text-[var(--muted)]">
                  {featured[0].artistString}
                  {featured[0].releaseYear ? ` · ${featured[0].releaseYear}` : ''}
                </span>
                {/* 설명이 짧거나 없어도 왼쪽 블록 높이가 흔들리지 않게
                    2열 배치에서만 3줄 높이를 확보한다. 남는 몇 px 차이는
                    mt-auto가 설명 위 여백으로 흡수해 하단을 맞춘다. */}
                <span
                  aria-hidden={!featured[0].comment}
                  className={`mt-auto line-clamp-3 pt-1.5 text-[13px] leading-relaxed break-keep text-[var(--muted)] min-[560px]:min-h-[4.5rem] sm:pt-2 sm:text-sm sm:min-h-[4.75rem] ${
                    featured[0].comment ? 'block' : 'hidden min-[560px]:block'
                  }`}
                >
                  {featured[0].comment ?? ''}
                </span>
              </a>
            )}
            <ul
              className={`mx-auto grid w-full max-w-[480px] grid-cols-2 gap-3.5 min-[560px]:max-w-none sm:gap-5 ${
                featured.length >= 5 ? 'min-[560px]:grid-rows-2' : 'content-start'
              }`}
            >
              {featured.slice(1).map((album) => (
                <li key={album.id} className="min-h-0">
                  <a
                    href={`#${album.anchorId}`}
                    className={`group flex flex-col ${
                      featured.length >= 5 ? 'h-full' : 'h-full min-[560px]:h-auto'
                    }`}
                  >
                    {album.coverUrl ? (
                      <Image
                        unoptimized
                        src={album.coverUrl}
                        alt={`${album.name} 커버`}
                        width={360}
                        height={360}
                        className="aspect-square w-full rounded-xl object-cover ring-[1.5px] ring-black/10 transition-transform duration-200 group-hover:-translate-y-1 dark:ring-white/10"
                      />
                    ) : (
                      <div aria-hidden className="flex aspect-square w-full items-center justify-center rounded-xl bg-[var(--mint-band)] text-3xl font-black text-[var(--accent)]">
                        ♪
                      </div>
                    )}
                    <span className="mt-2 line-clamp-2 block text-[13px] leading-[1.125rem] font-extrabold tracking-tight break-keep text-[var(--ink)] sm:mt-2.5 sm:text-sm sm:leading-5 lg:truncate">
                      {album.name}
                    </span>
                    {/* 제목 줄 수가 달라도 같은 행 카드 하단이 맞도록
                        아티스트 줄을 카드 아래에 붙인다. */}
                    <span className="mt-auto block truncate pt-0.5 text-[13px] leading-[1.125rem] text-[var(--muted)]">
                      {album.artistString}
                      {album.releaseYear ? ` · ${album.releaseYear}` : ''}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {albums.length === 0 ? (
        <p className="py-16 text-center text-sm text-[var(--muted)]">
          아직 소개할 앨범이 없습니다.
        </p>
      ) : (
        <Suspense>
          <AlbumListClient albums={listAlbums} />
        </Suspense>
      )}
    </div>
  );
}
