import { unstable_cache } from "next/cache";

export interface PlaylistTrack {
  id: string;
  title: string;
  artist: string;
  thumbnail: string;
  url: string;
}

export interface PlaylistTracks {
  totalResults: number;
  items: PlaylistTrack[];
}

// --- YouTube ---
// googleapis(195MB)를 플레이리스트 조회 하나로 쓰던 것을 YouTube Data API
// 직접 fetch로 교체했다 (감사 22). 응답 형태는 아래 인터페이스로 검증한다.

interface YouTubePlaylistItem {
  snippet?: {
    title?: string;
    videoOwnerChannelTitle?: string;
    resourceId?: { videoId?: string };
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
    };
  };
}

interface YouTubePlaylistItemsResponse {
  items?: YouTubePlaylistItem[];
  nextPageToken?: string;
  pageInfo?: { totalResults?: number };
}

async function getYouTubePlaylist(playlistId: string): Promise<PlaylistTracks> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    throw new Error("YOUTUBE_API_KEY is not configured");
  }
  let items: PlaylistTrack[] = [];
  let nextPageToken: string | undefined = undefined;
  let totalResults = 0;

  for (let i = 0; i < 4; i++) {
    try {
      const apiUrl = new URL(
        "https://www.googleapis.com/youtube/v3/playlistItems",
      );
      apiUrl.searchParams.set("part", "snippet");
      apiUrl.searchParams.set("playlistId", playlistId);
      apiUrl.searchParams.set("maxResults", "50");
      apiUrl.searchParams.set("key", apiKey);
      if (nextPageToken) apiUrl.searchParams.set("pageToken", nextPageToken);

      // 외부 API가 매달리면 함수 타임아웃까지 기다리지 않게 상한을 둔다.
      const response = await fetch(apiUrl.toString(), {
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          `YouTube playlistItems failed: ${response.status} ${body.slice(0, 300)}`,
        );
      }
      const data = (await response.json()) as YouTubePlaylistItemsResponse;

      if (i === 0) {
        const reportedTotal = data.pageInfo?.totalResults;
        totalResults =
          typeof reportedTotal === "number" && reportedTotal > 0
            ? reportedTotal
            : 0;
      }

      const fetchedItems = (Array.isArray(data.items) ? data.items : [])
        .map((item): PlaylistTrack | null => {
          const snippet = item.snippet;
          const videoId = snippet?.resourceId?.videoId;
          if (!snippet || !videoId) return null;
          return {
            id: videoId,
            title: snippet.title || "Untitled",
            artist: snippet.videoOwnerChannelTitle || "Unknown Artist",
            thumbnail:
              snippet.thumbnails?.high?.url ||
              snippet.thumbnails?.medium?.url ||
              "",
            url: `https://www.youtube.com/watch?v=${videoId}`,
          };
        })
        .filter((track): track is PlaylistTrack => track !== null);

      items = [...items, ...fetchedItems];
      nextPageToken =
        typeof data.nextPageToken === "string" ? data.nextPageToken : undefined;
      if (!nextPageToken) break;
    } catch (error) {
      console.error("Error fetching YouTube page:", error);
      // 첫 페이지 실패(키 제한·할당량 등)는 빈 목록으로 숨기지 않고
      // throw해서 500으로 올리고, 실패 응답이 캐시되지 않게 한다.
      // 중간 페이지 실패는 이미 가져온 곡까지만 반환한다.
      if (i === 0) throw error;
      break;
    }
  }

  return { totalResults, items };
}

// --- 캐시 래퍼 ---
// 예전에는 /api/playlist가 자기 자신의 하위 라우트를 fetch(revalidate)로
// 호출해 캐시했는데, 프리뷰 Deployment Protection에 내부 호출이 막혔다.
// unstable_cache로 같은 6시간 캐시를 직접 건다. throw된 실패는 캐시되지 않는다.
export const getPlaylistTracks = unstable_cache(
  async (playlistId: string): Promise<PlaylistTracks> =>
    getYouTubePlaylist(playlistId),
  ["playlist-tracks"],
  {
    revalidate: 21600, // 6시간 캐시 (하루 4번)
    tags: ["playlist-tracks"],
  },
);
