import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import {
  assertNonEmpty,
  EmptyCacheResultError,
  isEmptyCacheResultError,
} from "@/lib/emptyCacheResult";

export interface YouTubeVideoMeta {
  title: string;
  author: string;
}

/**
 * YouTube oEmbed로 영상 제목·채널명을 조회한다 (어드민 목록 표시용).
 * 삭제·비공개·잘못된 영상은 null, 네트워크 등 일시적 실패는 throw해
 * 실패 결과가 캐시에 남지 않게 한다. 영상별 6시간 캐시.
 */
const getYouTubeVideoMetaCached = unstable_cache(
  async (videoId: string): Promise<YouTubeVideoMeta | null> => {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`,
      )}&format=json`,
      { signal: AbortSignal.timeout(5000) },
    );
    if ([400, 401, 403, 404].includes(res.status)) {
      throw new EmptyCacheResultError("youtube-video-meta");
    }
    if (!res.ok) throw new Error(`YouTube oEmbed ${res.status}`);
    const data: unknown = await res.json();
    if (!data || typeof data !== "object") {
      throw new EmptyCacheResultError("youtube-video-meta");
    }
    const { title, author_name: authorName } = data as {
      title?: unknown;
      author_name?: unknown;
    };
    if (typeof title !== "string" || !title) {
      throw new EmptyCacheResultError("youtube-video-meta");
    }
    return {
      title,
      author: typeof authorName === "string" ? authorName : "",
    };
  },
  ["youtube-video-meta-v2"],
  { revalidate: 21600, tags: ["youtube-video-meta"] },
);

export async function getYouTubeVideoMeta(
  videoId: string,
): Promise<YouTubeVideoMeta | null> {
  try {
    return await getYouTubeVideoMetaCached(videoId);
  } catch {
    return null;
  }
}

/**
 * 일시 실패를 throw하는 조회. 결과를 다시 캐시에 넣는 호출부
 * (시즌 랭킹 목록)가 제목 없는 열화 결과를 캐시하지 않게 쓴다.
 * 삭제·비공개 같은 영구 실패만 null이다.
 */
export async function getYouTubeVideoMetaOrThrow(
  videoId: string,
): Promise<YouTubeVideoMeta | null> {
  try {
    return await getYouTubeVideoMetaCached(videoId);
  } catch (error) {
    // 삭제·비공개(영구 실패)만 null, 일시 실패는 throw해
    // 호출부 목록 캐시가 열화 결과로 교체되지 않게 한다.
    if (isEmptyCacheResultError(error)) return null;
    throw error;
  }
}

export interface VocaPick {
  id: number;
  videoId: string;
  comment: string | null;
}

/**
 * 모든 추천 비디오(VocaPick)를 조회합니다.
 * DB 데이터라 기간 만료 없이 어드민 수정 시 태그 무효화로만 갱신됩니다.
 */
export const getVocaPicks = unstable_cache(
  async (): Promise<VocaPick[]> => {
    const picks = await prisma.vocaPick.findMany({
      orderBy: {
        id: 'desc', // 최신순
      },
    });

    return assertNonEmpty(
      picks.map((pick) => ({
        id: pick.id,
        videoId: pick.video_id,
        comment: pick.comment,
      })),
      "picks",
    );
  },
  ['voca-picks-list-v2'], // Cache Key (v2: 빈 목록 캐시 버림)
  { 
    revalidate: false, // DB 데이터: 어드민 수정 시 태그 무효화로만 갱신
    tags: ['voca-picks'] // Cache Tag
  }
);
