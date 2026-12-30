import { NextRequest, NextResponse } from "next/server";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  getAlbumDelegate,
  isMissingAlbumColumnError,
  isVocadbIdNotNullError,
} from "@/services/albumService";
import { hasAlbumEditValues, parseAlbumEditBody } from "@/lib/albumEdit";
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
import { getVocaDbAlbumName } from "@/services/albumService";
import { deleteReplacedStorageImage } from "@/lib/imageUpload";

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
    // vocadbId null/빈 값은 직접 등록 앨범. 키 자체가 없으면 기존 값을 유지한다
    // (추천 노출 토글처럼 일부만 보내는 호출 대비).
    const vocadbId =
      body.vocadbId === undefined
        ? undefined
        : body.vocadbId === null || body.vocadbId === ""
          ? null
          : Number(body.vocadbId);
    if (
      (vocadbId !== undefined &&
        vocadbId !== null &&
        (!Number.isInteger(vocadbId) ||
          vocadbId <= 0 ||
          vocadbId > 2_147_483_647)) ||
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
    const beforeAlbum = await delegate.findUnique({ where: { id: albumId } });
    if (
      order !== undefined &&
      (!Number.isInteger(order) || Math.abs(order) > 100_000)
    ) {
      return NextResponse.json(
        { message: "순서는 정수여야 합니다." },
        { status: 400 },
      );
    }
    const edit = parseAlbumEditBody(body);
    if (edit && "error" in edit) {
      return NextResponse.json({ message: edit.error }, { status: 400 });
    }
    if (vocadbId === null && edit && !edit.title) {
      return NextResponse.json(
        { message: "직접 등록 앨범은 제목을 입력해 주세요." },
        { status: 400 },
      );
    }
    const baseData = {
      ...(vocadbId !== undefined ? { vocadb_id: vocadbId } : {}),
      comment:
        typeof body.comment === "string" && body.comment.trim()
          ? body.comment.trim()
          : null,
      is_featured: Boolean(body.isFeatured),
      ...(order !== undefined ? { order } : {}),
    };
    let album;
    try {
      // 수정본 키가 없으면(edit=null) 기존 수정본을 건드리지 않는다.
      album = await delegate.update({
        where: { id: albumId },
        data: { ...baseData, ...(edit ?? {}) },
      });
    } catch (error) {
      if (vocadbId === null && isVocadbIdNotNullError(error)) {
        return NextResponse.json(
          {
            message:
              '직접 등록하려면 DB에서 먼저 실행해 주세요: ALTER TABLE "voca_album" ALTER COLUMN "vocadb_id" DROP NOT NULL;',
          },
          { status: 500 },
        );
      }
      if (!isMissingAlbumColumnError(error)) throw error;
      if (edit && hasAlbumEditValues(edit)) {
        return NextResponse.json(
          {
            message:
              "앨범 수정본 컬럼이 없습니다. DB 마이그레이션 SQL을 먼저 실행해 주세요.",
          },
          { status: 500 },
        );
      }
      album = await delegate.update({ where: { id: albumId }, data: baseData });
    }
    revalidateAlbums();
    const albumMeta =
      album.vocadb_id != null
        ? await getVocaDbAlbumName(album.vocadb_id)
        : null;
    const albumLabel =
      album.title ?? albumMeta?.name ?? `VocaDB 앨범 #${album.vocadb_id}`;
    await deleteReplacedStorageImage(beforeAlbum?.cover_url, album.cover_url);
    await recordAudit(session.user, "update", "albums", album.id, albumLabel, changedFieldsDetail(beforeAlbum, album, { vocadb_id: "앨범", title: "제목", artist: "아티스트", release_year: "발매연도", release_date: "발매일", cover_url: "표지", tracks: "추천 트랙", purchase_links: "링크", disc_type: "종류", genres: "장르", vocalists: "보컬로이드", producers: "참여 프로듀서", comment: "코멘트", is_featured: { label: "추천 노출", toggle: true }, order: "순서" }));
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
