import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";
import { normalizeYouTubePlaylistId } from "@/lib/validation";

export interface VocaPlaylist {
  id: string; // playlist_id (외부 ID)
  platform: 'youtube';
  title: string; // name -> title로 매핑
  description?: string;
  creator?: string;
  isSlider: boolean;
  sortId: number; // 내부 등록 순서 (전체 목록 최신순/오래된순 정렬 기준)
  featuredOrder: number; // 추천 플리 순서 (추천 노출 항목끼리만 의미 있음)
}

export const getVocaPlaylists = unstable_cache(
  async (): Promise<VocaPlaylist[]> => {
    // 스포티파이는 정책상 타인 플레이리스트 곡 조회가 막혀 공개 페이지에서 제외한다.
    // DB 행은 남겨두므로 정책이 바뀌면 이 필터만 풀면 된다.
    const playlists = await prisma.vocaPlaylist.findMany({
      where: { platform: 'youtube' },
      // 전체 목록은 등록 최신순. 추천 순서는 featuredOrder로 따로 정렬한다.
      orderBy: { id: 'desc' },
    });

    return assertNonEmpty(playlists.map((pl) => ({
      id: normalizeYouTubePlaylistId(pl.playlist_id) ?? pl.playlist_id,
      platform: 'youtube',
      title: pl.name,
      sortId: pl.id,
      featuredOrder: pl.order,
      description: pl.description || undefined,
      creator: pl.creator || undefined,
      isSlider: pl.is_slider,
    })), "playlists");
  },
  ['voca-playlists-list-youtube-only-v3'],
  { 
    revalidate: false, // DB 데이터: 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신
    tags: ['voca-playlists']
  }
);
