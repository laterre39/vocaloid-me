import { Suspense } from 'react';
import PlaylistsClient from '@/components/PlaylistsClient';
import { Metadata } from "next";
import { createPageMetadata } from '@/lib/seo';
import { getVocaPlaylists } from "@/services/playlistService";
import { withFallback } from "@/lib/safeData";

export const metadata: Metadata = createPageMetadata({
  path: '/playlists',
  title: '플레이리스트',
  description:
    '큐레이터가 고른 추천 플리와 취향 저격 보카로 플리를 유튜브 플레이리스트로 바로 들어보세요.',
  keywords: ['보컬로이드 플레이리스트', '보카로 플리', '보컬로이드 추천곡', '하츠네 미쿠 플레이리스트'],
});

export default async function PlaylistsPage() {
  // DB에서 플레이리스트 목록 조회
  const playlists = await withFallback('플레이리스트 목록', getVocaPlaylists(), []);

  return (
    <div>
      <Suspense>
        <PlaylistsClient playlists={playlists} />
      </Suspense>
    </div>
  );
}
