'use client';

import FeaturedPlaylists from './FeaturedPlaylists';
import type { VocaPlaylist } from '@/services/playlistService';

interface HomePlaylistWidgetProps {
  playlists: VocaPlaylist[];
}

/**
 * 메인 추천 플레이리스트 위젯.
 * 플레이리스트 페이지의 기존 목록 카드와 분리된 위젯 전용 카드로,
 * 카드 안에서 유튜브 이동과 전체 트랙 확인까지 완결된다.
 */
export function HomePlaylistWidget({ playlists }: HomePlaylistWidgetProps) {
  return <FeaturedPlaylists playlists={playlists} />;
}
