import { VocaPlaylist } from "@/services/playlistService";
import PlaylistCardFeatured from "./PlaylistCardFeatured";

interface FeaturedPlaylistsProps {
  playlists: VocaPlaylist[];
}

/**
 * 메인 추천 플레이리스트 위젯 전용 그리드.
 * 플레이리스트 페이지는 기존 목록 카드(PlaylistCard)를 그대로 사용한다.
 * - 모바일: 세로 카드 1열
 * - 폴드·태블릿(560~1023px): 가로 카드 1열로 쌓아 3열로 우그러뜨리지 않는다
 * - PC(lg 이상): 추천 개수만큼 열을 나눠 빈 공간 없이 균형 있게 배치
 */
export default function FeaturedPlaylists({ playlists }: FeaturedPlaylistsProps) {
  const desktopColumns =
    playlists.length >= 3
      ? "lg:grid-cols-3"
      : playlists.length === 2
        ? "lg:mx-auto lg:max-w-4xl lg:grid-cols-2"
        : "lg:mx-auto lg:max-w-md lg:grid-cols-1";
  return (
    <div className={`grid grid-cols-1 gap-5 sm:gap-6 ${desktopColumns}`}>
      {playlists.map((playlist, index) => (
        <PlaylistCardFeatured
          key={`${playlist.platform}-${playlist.id}`}
          playlistId={playlist.id}
          platform={playlist.platform}
          playlistTitle={playlist.title}
          description={playlist.description}
          creator={playlist.creator}
          index={index}
        />
      ))}
    </div>
  );
}
