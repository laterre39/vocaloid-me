import { revalidatePath, revalidateTag } from "next/cache";
import {
  isOptionalBoundedString,
  normalizeYouTubeVideoId,
  TEXT_LIMITS,
} from "@/lib/validation";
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
  comment: string | null;
}

/** 등록·수정 입력 검증. 실패하면 한국어 오류 문구를 돌려준다. */
export function parseClassicInput(
  body: Record<string, unknown>,
): { input: ClassicInput } | { error: string } {
  const { year, half, rank, videoId, comment } = body;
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
  if (!isOptionalBoundedString(comment, TEXT_LIMITS.comment)) {
    return { error: "설명이 너무 깁니다." };
  }
  return {
    input: {
      year,
      half,
      rank,
      videoId: normalizedVideoId,
      comment: typeof comment === "string" && comment.trim() ? comment : null,
    },
  };
}

export async function withClassicMeta(row: VocaClassicRow) {
  const meta = await getYouTubeVideoMeta(row.video_id);
  return {
    ...row,
    title: meta?.title ?? null,
    author: meta?.author ?? null,
  };
}

export function revalidateClassics() {
  revalidateTag("voca-classics");
  revalidatePath("/");
  revalidatePath("/music");
}
