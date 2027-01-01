import { NextRequest, NextResponse } from "next/server";
import prisma, { runWithSoftDeleteFallback, wasRevived } from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  isOptionalBoundedString,
  isRequiredBoundedString,
  isValidIds,
  isValidOrderItems,
  normalizeYouTubePlaylistId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";
import { isMissingColumnError } from "@/lib/prismaError";

// 목록 조회
export async function GET() {
  const session = await requirePermission("playlists");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    let playlists;
    try {
      playlists = await prisma.vocaPlaylist.findMany({
        orderBy: { id: 'desc' },
      });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      const legacy = await prisma.vocaPlaylist.findMany({
        orderBy: { id: 'desc' },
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
      playlists = legacy.map((playlist) => ({
        ...playlist,
        is_official: true,
      }));
    }
    return NextResponse.json(playlists);
  } catch (error) {
    console.error("Error fetching playlists:", error);
    return NextResponse.json({ message: "플레이리스트 조회에 실패했습니다." }, { status: 500 });
  }
}

// 플레이리스트 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("playlists");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { playlistId, platform, name, description, creator, isSlider, isOfficial } = body;

    if (!playlistId || !platform || !name) {
      return NextResponse.json({ message: "필수 항목을 입력해 주세요." }, { status: 400 });
    }

    if (
      !isRequiredBoundedString(name, TEXT_LIMITS.name) ||
      !isOptionalBoundedString(description, TEXT_LIMITS.description) ||
      !isOptionalBoundedString(creator, TEXT_LIMITS.creator) ||
      (isSlider !== undefined && typeof isSlider !== "boolean") ||
      (isOfficial !== undefined && typeof isOfficial !== "boolean")
    ) {
      return NextResponse.json({ message: "입력값이 올바르지 않습니다." }, { status: 400 });
    }

    // 스포티파이는 정책상 곡 조회가 막혀 신규 등록을 받지 않는다.
    if (platform !== "youtube") {
      return NextResponse.json({ message: "유튜브 플레이리스트만 등록할 수 있습니다." }, { status: 400 });
    }

    const lastPlaylist = await prisma.vocaPlaylist.findFirst({
      orderBy: { order: 'desc' },
    });
    const nextOrder = (lastPlaylist?.order ?? 0) + 1;

    const normalizedId = normalizeYouTubePlaylistId(playlistId);
    if (!normalizedId) {
      return NextResponse.json({ message: "올바른 유튜브 플레이리스트 ID나 링크를 입력해 주세요." }, { status: 400 });
    }

    // 추천으로 등록하면 해당 구분 추천 순서의 맨 뒤에 붙인다.
    // 공식은 0번대, 비공식은 100번대 order 구간을 쓴다.
    let featuredOrder = nextOrder;
    if (isSlider) {
      const official = isOfficial ?? true;
      try {
        const count = await prisma.vocaPlaylist.count({
          where: { is_slider: true, is_official: official },
        });
        featuredOrder = (official ? 0 : 100) + count;
      } catch (error) {
        if (!isMissingColumnError(error)) throw error;
        if (official) {
          featuredOrder = await prisma.vocaPlaylist.count({
            where: { is_slider: true },
          });
        } else {
          // 컬럼이 없으면 아래 생성 단계에서 SQL 실행 안내를 반환한다.
          featuredOrder = 100;
        }
      }
    }
    const createData = {
      playlist_id: normalizedId,
      platform,
      name,
      description,
      creator,
      is_slider: isSlider || false,
      is_official: isOfficial ?? true,
      order: featuredOrder,
    };
    let newPlaylist;
    try {
      newPlaylist = await prisma.vocaPlaylist.create({ data: createData });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      if (createData.is_official === false) {
        return NextResponse.json(
          {
            message:
              "공식·비공식 구분 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.",
          },
          { status: 400 },
        );
      }
      const legacyData = { ...createData };
      delete (legacyData as Partial<typeof createData>).is_official;
      const legacy = await prisma.vocaPlaylist.create({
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
      newPlaylist = { ...legacy, is_official: true };
    }

    revalidateTag("voca-playlists");
    revalidateTag("playlist-tracks");
    revalidatePath("/playlists");

    await recordAudit(session.user, wasRevived(newPlaylist) ? "restore" : "create", "playlists", newPlaylist.id, newPlaylist.name, wasRevived(newPlaylist) ? "재등록 복구" : null);
    return NextResponse.json(newPlaylist);
  } catch (error) {
    console.error("Error creating playlist:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "플레이리스트 등록에 실패했습니다." }, { status: 500 });
  }
}

// 추천 플레이리스트 순서 일괄 변경 (PATCH)
// 공식·비공식 추천 순서를 각각 따로 조정한다. 전체 목록은 최신순/오래된순이다.
export async function PATCH(request: NextRequest) {
  const session = await requirePermission("playlists");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { items, isOfficial } = body; // items: [{ id: 1, order: 0 }, ...]

    if (!isValidOrderItems(items) || typeof isOfficial !== "boolean") {
      return NextResponse.json({ message: "입력값이 올바르지 않습니다." }, { status: 400 });
    }

    let sliders: Array<{ id: number; is_official: boolean; order: number }>;
    try {
      sliders = await prisma.vocaPlaylist.findMany({
        where: { is_slider: true },
        select: { id: true, is_official: true, order: true },
      });
    } catch (error) {
      if (!isMissingColumnError(error)) throw error;
      if (!isOfficial) {
        return NextResponse.json(
          {
            message:
              "공식·비공식 구분 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.",
          },
          { status: 400 },
        );
      }
      const legacy = await prisma.vocaPlaylist.findMany({
        where: { is_slider: true },
        select: { id: true, order: true },
      });
      sliders = legacy.map((playlist: { id: number; order: number }) => ({
        ...playlist,
        is_official: true,
      }));
    }

    // 선택한 구분의 추천 노출 항목 전체와 정확히 일치할 때만 저장한다.
    // 조정 중에 추천 노출이나 구분이 바뀌면 부분 순서가 섞이는 것을 막는다.
    const categorySliders = sliders.filter(
      (playlist) => playlist.is_official === isOfficial,
    );
    const sliderIds = new Set(categorySliders.map((p) => p.id));
    const itemIds = items.map((item: { id: number }) => item.id);
    if (
      itemIds.length !== sliderIds.size ||
      new Set(itemIds).size !== itemIds.length ||
      itemIds.some((id: number) => !sliderIds.has(id))
    ) {
      return NextResponse.json(
        {
          message:
            "추천 플레이리스트 목록이 바뀌었습니다. 새로고침 후 다시 시도해 주세요.",
        },
        { status: 400 },
      );
    }

    // 구분별 순서를 한 order 컬럼에 함께 저장한다.
    // 공식은 0번대, 비공식은 100번대를 써서 각 탭 안 순서를 따로 유지하고,
    // 메인에서는 공식 추천이 먼저 표시되게 한다. 다른 구분은 기존 상대
    // 순서를 유지한 채 자기 구간으로 정규화한다.
    const otherIds = sliders
      .filter((playlist) => playlist.is_official !== isOfficial)
      .sort((a, b) => a.order - b.order || b.id - a.id)
      .map((playlist) => playlist.id);
    const updates = [
      ...itemIds.map((id: number, index: number) => ({
        id,
        order: (isOfficial ? 0 : 100) + index,
      })),
      ...otherIds.map((id, index) => ({
        id,
        order: (isOfficial ? 100 : 0) + index,
      })),
    ];

    // 트랜잭션으로 일괄 업데이트
    await runWithSoftDeleteFallback(() =>
      prisma.$transaction(
        updates.map((item) =>
          prisma.vocaPlaylist.update({
            where: { id: item.id },
            data: { order: item.order },
            select: { id: true },
          }),
        ),
      ),
    );

    revalidateTag("voca-playlists");
    revalidateTag("playlist-tracks");
    revalidatePath("/playlists");

    await recordAudit(
      session.user,
      "update",
      "playlists",
      null,
      `${isOfficial ? "공식" : "비공식"} 추천 플레이리스트 순서 변경 (${items.length}건)`,
    );
    return NextResponse.json({ message: "순서 저장이 완료됐습니다." });
  } catch (error) {
    console.error("Error updating order:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "순서 수정에 실패했습니다." }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("playlists");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("playlists", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidateTag("voca-playlists");
    revalidateTag("playlist-tracks");
    revalidatePath("/playlists");

    return NextResponse.json({ message: "플레이리스트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting playlists:", error);
    return NextResponse.json({ message: "플레이리스트 삭제에 실패했습니다." }, { status: 500 });
  }
}
