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
        title="앨범 소개"
        description="엄선한 보컬로이드 앨범을 소개합니다"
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
          <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-5 md:grid-cols-2">
            {featured[0] && (
              <a
                href={`#${featured[0].anchorId}`}
                className="group relative block overflow-hidden rounded-2xl ring-[1.5px] ring-black/10 dark:ring-white/10"
              >
                {featured[0].coverUrl ? (
                  <Image
                    unoptimized
                    src={featured[0].coverUrl}
                    alt={`${featured[0].name} 커버`}
                    width={720}
                    height={720}
                    className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] md:aspect-auto md:h-full md:min-h-[22rem]"
                  />
                ) : (
                  <div aria-hidden className="flex aspect-[4/3] w-full items-center justify-center bg-[var(--mint-band)] text-5xl font-black text-[var(--accent)]">
                    ♪
                  </div>
                )}
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 via-black/35 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-6">
                  <span className="line-clamp-2 text-lg leading-snug font-extrabold tracking-tight break-keep sm:truncate sm:text-xl">
                    {featured[0].name}
                  </span>
                  <span className="mt-1 block truncate text-sm text-white/85">
                    {featured[0].artistString}
                    {featured[0].releaseYear ? ` · ${featured[0].releaseYear}` : ''}
                  </span>
                  {featured[0].comment && (
                    <span className="mt-1.5 line-clamp-2 block text-[13px] leading-relaxed break-keep text-white/90 sm:mt-2 sm:text-sm">
                      {featured[0].comment}
                    </span>
                  )}
                </span>
              </a>
            )}
            <ul className="grid grid-cols-2 gap-3.5 sm:gap-5">
              {featured.slice(1).map((album) => (
                <li key={album.id}>
                  <a href={`#${album.anchorId}`} className="group block">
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
                    <span className="mt-2 line-clamp-2 block text-[13px] leading-snug font-extrabold tracking-tight break-keep text-[var(--ink)] sm:mt-2.5 sm:truncate sm:text-sm">
                      {album.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-[var(--muted)]">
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
