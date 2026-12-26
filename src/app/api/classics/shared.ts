import { revalidatePath, revalidateTag } from "next/cache";
import { normalizeYouTubeVideoId } from "@/lib/validation";
import {
  isValidClassicHalf,
  isValidClassicRank,
  isValidClassicYear,
} from "@/lib/classicPeriod";
import { getYouTubeVideoMeta } from "@/services/pickService";
import type { VocaClassicRow } from "@/services/classicService";

export interface ClassicInput {
  year: number;
  half: 1 | 2;
  rank: number;
  videoId: string;
}

/** 등록·수정 입력 검증. 실패하면 한국어 오류 문구를 돌려준다. */
export function parseClassicInput(
  body: Record<string, unknown>,
): { input: ClassicInput } | { error: string } {
  const { year, half, rank, videoId } = body;
  if (!isValidClassicYear(year)) {
    return { error: "연도를 올바르게 입력해 주세요." };
  }
  if (!isValidClassicHalf(half)) {
    return { error: "상반기·하반기 중 하나를 선택해 주세요." };
  }
  if (!isValidClassicRank(rank)) {
    return { error: "순위는 1~50 사이로 입력해 주세요." };
  }
  const normalizedVideoId = normalizeYouTubeVideoId(videoId);
  if (!normalizedVideoId) {
    return { error: "올바른 유튜브 영상 ID나 링크를 입력해 주세요." };
  }
  // 설명(comment)은 더 이상 쓰지 않는다. 옛 클라이언트가 보내도 무시한다.
  return {
    input: {
      year,
      half,
      rank,
      videoId: normalizedVideoId,
    },
  };
}

export async function withClassicMeta(row: VocaClassicRow) {
  const meta = await getYouTubeVideoMeta(row.video_id);
  // DB 행에 남은 comment 등 쓰지 않는 필드는 응답에서 제외한다.
  const { id, year, half, rank, video_id, is_featured } = row;
  return {
    id,
    year,
    half,
    rank,
    video_id,
    is_featured,
    title: meta?.title ?? null,
    author: meta?.author ?? null,
  };
}

export function revalidateClassics() {
  revalidateTag("voca-classics");
  revalidatePath("/");
  revalidatePath("/music");
}
