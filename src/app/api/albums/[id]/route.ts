import { NextRequest, NextResponse } from "next/server";
import { revalidateTag, revalidatePath } from "next/cache";
import { getAlbumDelegate, getVocaDbAlbumName } from "@/services/albumService";
import { requirePermission } from "@/lib/adminAuth";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";
import {
  isOptionalBoundedString,
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";
import { softDeleteResources } from "@/lib/softDelete";

async function requireAdmin() {
  return requirePermission("albums");
}

function revalidateAlbums() {
  revalidateTag("voca-albums");
  revalidatePath("/");
  revalidatePath("/albums");
}

// 앨범 큐레이션 수정
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const delegate = getAlbumDelegate();
  if (!delegate) {
    return NextResponse.json(
      { message: "앨범 테이블이 없습니다. 마이그레이션을 적용해 주세요." },
      { status: 500 },
    );
  }
  try {
    const { id } = await params;
    const albumId = parseIntId(id);
    if (albumId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const vocadbId = Number(body.vocadbId);
    if (
      !Number.isInteger(vocadbId) ||
      vocadbId <= 0 ||
      vocadbId > 2_147_483_647 ||
      !isOptionalBoundedString(body.comment, TEXT_LIMITS.comment)
    ) {
      return NextResponse.json(
        { message: "VocaDB 앨범 ID는 양의 정수여야 합니다." },
        { status: 400 },
      );
    }
    // order를 보내지 않으면 기존 순서를 유지한다. 0으로 덮으면
    // 순서가 중복돼 목록 정렬이 흔들린다.
    const order =
      body.order === undefined || body.order === null
        ? undefined
        : Number(body.order);
    if (
      order !== undefined &&
      (!Number.isInteger(order) || Math.abs(order) > 100_000)
    ) {
      return NextResponse.json(
        { message: "순서는 정수여야 합니다." },
        { status: 400 },
      );
    }
    const beforeAlbum = await delegate.findUnique({ where: { id: albumId } });
    const album = await delegate.update({
      where: { id: albumId },
      data: {
        vocadb_id: vocadbId,
        comment:
          typeof body.comment === "string" && body.comment.trim()
            ? body.comment.trim()
            : null,
        is_featured: Boolean(body.isFeatured),
        ...(order !== undefined ? { order } : {}),
      },
    });
    revalidateAlbums();
    const albumMeta = await getVocaDbAlbumName(album.vocadb_id);
    await recordAudit(session.user, "update", "albums", album.id, albumMeta?.name ?? `VocaDB 앨범 #${album.vocadb_id}`, changedFieldsDetail(beforeAlbum, album, { vocadb_id: "앨범", comment: "코멘트", is_featured: { label: "추천 노출", toggle: true }, order: "순서" }));
    return NextResponse.json(album);
  } catch (error) {
    console.error("앨범 수정 실패:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }

    return NextResponse.json(
      { message: "앨범 수정에 실패했습니다." },
      { status: 500 },
    );
  }
}

// 앨범 큐레이션 삭제
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requirePermission("albums");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }
  const delegate = getAlbumDelegate();
  if (!delegate) {
    return NextResponse.json(
      { message: "앨범 테이블이 없습니다. 마이그레이션을 적용해 주세요." },
      { status: 500 },
    );
  }
  try {
    const { id } = await params;
    const albumId = parseIntId(id);
    if (albumId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const deletedCount = await softDeleteResources("albums", [albumId], session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }
    revalidateAlbums();
    return NextResponse.json({ message: "앨범 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("앨범 삭제 실패:", error);
    return NextResponse.json(
      { message: "앨범 삭제에 실패했습니다." },
      { status: 500 },
    );
  }
}
