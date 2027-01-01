import { VocaPlaylist } from "@/services/playlistService";
import PlaylistCardFeatured from "./PlaylistCardFeatured";

interface FeaturedPlaylistsProps {
  playlists: VocaPlaylist[];
}

/**
 * 메인 추천 플레이리스트 위젯 전용 커버 카드 그리드.
 * 플레이리스트 페이지는 기존 목록 카드(PlaylistCard)를 그대로 사용한다.
 * - 모바일: 다음 카드가 살짝 보이는 가로 스크롤 스냅
 * - 폴드·태블릿: 카드 최소 너비를 확보한 가로 스크롤 스냅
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
    <div
      className={`-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[560px]:gap-5 lg:mx-0 lg:grid lg:overflow-visible lg:px-0 lg:pb-0 ${desktopColumns}`}
    >
      {playlists.map((playlist, index) => (
        <div
          key={`${playlist.platform}-${playlist.id}`}
          className="w-[84%] shrink-0 snap-start min-[560px]:w-[46%] lg:w-auto"
        >
          <PlaylistCardFeatured
            playlistId={playlist.id}
            platform={playlist.platform}
            playlistTitle={playlist.title}
            description={playlist.description}
            creator={playlist.creator}
            index={index}
          />
        </div>
      ))}
    </div>
  );
}
