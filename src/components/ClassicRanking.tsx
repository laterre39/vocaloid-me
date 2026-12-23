import { SongList } from "@/components/SongList";
import type { ClassicSong } from "@/services/classicService";
import type { Song } from "@/types/song";

/** 명곡 랭킹 곡을 공용 랭킹 카드(SongList) 형태로 바꾼다. */
export function classicSongToSong(classic: ClassicSong): Song {
  const url = `https://www.youtube.com/watch?v=${classic.videoId}`;
  return {
    rank: classic.rank,
    title: classic.title,
    artist: classic.author,
    duration: "",
    thumbnailUrl: `https://i.ytimg.com/vi/${classic.videoId}/mqdefault.jpg`,
    platformId: classic.videoId,
    mainUrl: url,
    pvs: [{ id: classic.id, service: "Youtube", url }],
    webLinks: [],
  };
}

/** 메인 명곡 랭킹 그리드 (신곡 랭킹과 같은 2열/4열 배치). */
export function ClassicRankingGrid({ songs }: { songs: ClassicSong[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
      {songs.map((classic) => (
        <SongList
          key={classic.id}
          song={classicSongToSong(classic)}
          metaText={classic.comment}
        />
      ))}
    </div>
  );
}
