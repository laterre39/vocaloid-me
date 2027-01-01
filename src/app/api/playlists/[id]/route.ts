import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isOptionalBoundedString,
  isRequiredBoundedString,
  normalizeYouTubePlaylistId,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";
import { isMissingColumnError } from "@/lib/prismaError";

// 플레이리스트 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("playlists");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const playlistDbId = parseIntId(id);
    if (playlistDbId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { playlistId, platform, name, description, creator, isSlider, isOfficial } = body;

    if (
      (name !== undefined && !isRequiredBoundedString(name, TEXT_LIMITS.name)) ||
      !isOptionalBoundedString(description, TEXT_LIMITS.description) ||
      !isOptionalBoundedString(creator, TEXT_LIMITS.creator) ||
      (isSlider !== undefined && typeof isSlider !== "boolean") ||
      (isOfficial !== undefined && typeof isOfficial !== "boolean") ||
      (playlistId !== undefined &&
        (typeof playlistId !== "string" ||
          playlistId.length > TEXT_LIMITS.url))
    ) {
      return NextResponse.json({ message: "입력값이 올바르지 않습니다." }, { status: 400 });
    }

    // 기존 스포티파이 항목의 값 유지는 허용하되, 새로 스포티파이로 바꾸지는 못한다.
    if (platform !== "youtube") {
      const existing = await prisma.vocaPlaylist.findUnique({
        where: { id: playlistDbId },
        select: { platform: true },
      });
      if (!existing) {
        return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
      }
      if (existing.platform !== platform) {
        return NextResponse.json({ message: "유튜브 플레이리스트만 등록할 수 있습니다." }, { status: 400 });
      }
    }

    // 유튜브 항목은 URL/쿼리 꼬리가 붙은 ID를 정규화해 저장한다.
    // 기존 스포티파이 항목은 값을 그대로 유지한다.
    let normalizedId = playlistId;
    if (platform === "youtube") {
      const parsed = normalizeYouTubePlaylistId(playlistId);
      if (!parsed) {
        return NextResponse.json({ message: "올바른 유튜브 플레이리스트 ID나 링크를 입력해 주세요." }, { status: 400 });
      }
      normalizedId = parsed;
    }

    let beforePlaylist;
    try {
      beforePlaylist = await prisma.vocaPlaylist.findUnique({
        where: { id: playlistDbId },
      });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      const legacy = await prisma.vocaPlaylist.findUnique({
        where: { id: playlistDbId },
        select: {
          id: true,
          playlist_id: true,
          platform: true,
          name: true,
          description: true,
          creator: true,
          is_slider: true,
          order: true,
        },
      });
      beforePlaylist = legacy ? { ...legacy, is_official: true } : null;
    }
    const updateData: {
      playlist_id: string;
      platform: string;
      name: string;
      description?: string | null;
      creator?: string | null;
      is_slider?: boolean;
      is_official?: boolean;
      order?: number;
    } = {
      playlist_id: normalizedId,
      platform,
      name,
      description,
      creator,
      is_slider: isSlider,
      is_official: isOfficial,
    };
    // 추천을 새로 켜거나 추천 상태에서 구분을 바꾸면, 새 구분 추천
    // 순서의 맨 뒤로 붙인다. 공식 0번대·비공식 100번대 구간을 쓴다.
    if (beforePlaylist) {
      const nextIsSlider = isSlider ?? beforePlaylist.is_slider;
      const nextIsOfficial = isOfficial ?? beforePlaylist.is_official;
      if (
        nextIsSlider &&
        (!beforePlaylist.is_slider ||
          beforePlaylist.is_official !== nextIsOfficial)
      ) {
        try {
          const count = await prisma.vocaPlaylist.count({
            where: {
              is_slider: true,
              is_official: nextIsOfficial,
              id: { not: playlistDbId },
            },
          });
          updateData.order = (nextIsOfficial ? 0 : 100) + count;
        } catch (error) {
          if (!isMissingColumnError(error)) throw error;
          if (nextIsOfficial) {
            updateData.order = await prisma.vocaPlaylist.count({
              where: { is_slider: true, id: { not: playlistDbId } },
            });
          } else {
            // 컬럼이 없으면 아래 수정 단계에서 SQL 실행 안내를 반환한다.
            updateData.order = 100;
          }
        }
      }
    }
    let updatedPlaylist;
    try {
      updatedPlaylist = await prisma.vocaPlaylist.update({
        where: { id: playlistDbId },
        data: updateData,
      });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      if (isOfficial === false) {
        return NextResponse.json(
          {
            message:
              "공식·비공식 구분 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.",
          },
          { status: 400 },
        );
      }
      const legacyData = { ...updateData };
      delete (legacyData as Partial<typeof updateData>).is_official;
      const legacy = await prisma.vocaPlaylist.update({
        where: { id: playlistDbId },
        data: legacyData,
        select: {
          id: true,
          playlist_id: true,
          platform: true,
          name: true,
          description: true,
          creator: true,
          is_slider: true,
          order: true,
        },
      });
      updatedPlaylist = { ...legacy, is_official: true };
    }

    revalidateTag("voca-playlists");
    revalidateTag("playlist-tracks");
    revalidatePath("/playlists");

    await recordAudit(session.user, "update", "playlists", updatedPlaylist.id, updatedPlaylist.name, changedFieldsDetail(beforePlaylist, updatedPlaylist, { playlist_id: "플레이리스트 ID", platform: "플랫폼", name: "이름", description: "설명", creator: "큐레이터", is_slider: { label: "슬라이더 노출", toggle: true }, is_official: { label: "공식 여부", toggle: true } }));
    return NextResponse.json(updatedPlaylist);
  } catch (error) {
    console.error("Error updating playlist:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "플레이리스트 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("playlists");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const playlistDbId = parseIntId(id);
    if (playlistDbId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("playlists", [playlistDbId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-playlists");
    revalidateTag("playlist-tracks");
    revalidatePath("/playlists");

    return NextResponse.json({ message: "플레이리스트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting playlist:", error);
    return NextResponse.json({ message: "플레이리스트 삭제에 실패했습니다." }, { status: 500 });
  }
}
