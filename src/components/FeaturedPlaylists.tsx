import { VocaPlaylist } from "@/services/playlistService";
import PlaylistCardFeatured from "./PlaylistCardFeatured";

interface FeaturedPlaylistsProps {
  playlists: VocaPlaylist[];
  layout?: 'default' | 'page';
}

export default function FeaturedPlaylists({ playlists, layout = 'default' }: FeaturedPlaylistsProps) {
  return (
    <div className={layout === 'page' ? 'flex flex-col gap-6 sm:gap-8' : 'grid grid-cols-1 gap-6 lg:grid-cols-3'}>
      {playlists.map((playlist, index) => (
        <PlaylistCardFeatured
          key={`${playlist.platform}-${playlist.id}`}
          playlistId={playlist.id}
          platform={playlist.platform}
          playlistTitle={playlist.title}
          description={playlist.description}
          creator={playlist.creator}
          index={index}
          layout={layout}
        />
      ))}
    </div>
  );
}
