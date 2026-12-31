import { NextRequest, NextResponse } from "next/server";
import { revalidateTag, revalidatePath } from "next/cache";
import {
  findAlbumRows,
  getAlbumDelegate,
  getVocaAlbums,
  isMissingAlbumColumnError,
  isVocadbIdNotNullError,
} from "@/services/albumService";
import { hasAlbumEditValues, parseAlbumEditBody } from "@/lib/albumEdit";
import { requirePermission } from "@/lib/adminAuth";
import { recordAudit } from "@/lib/auditLog";
import { getVocaDbAlbumName } from "@/services/albumService";
import { wasRevived } from "@/lib/prisma";
import {
  isOptionalBoundedString,
  prismaErrorMessage,
  prismaErrorStatus,
  TEXT_LIMITS,
} from "@/lib/validation";

async function requireAdmin() {
  return requirePermission("albums");
}

function parseAlbumBody(body: Record<string, unknown>) {
  // vocadbId가 null/빈 값이면 VocaDB에 없는 앨범의 직접 등록이다.
  const vocadbId =
    body.vocadbId === null || body.vocadbId === undefined || body.vocadbId === ""
      ? null
      : Number(body.vocadbId);
  if (
    (vocadbId !== null &&
      (!Number.isInteger(vocadbId) ||
        vocadbId <= 0 ||
        vocadbId > 2_147_483_647)) ||
    !isOptionalBoundedString(body.comment, TEXT_LIMITS.comment)
  ) {
    return null;
  }
  const comment =
    typeof body.comment === "string" && body.comment.trim()
      ? body.comment.trim()
      : null;
  const order =
    body.order === undefined || body.order === null
      ? undefined
      : Number(body.order);
  if (
    order !== undefined &&
    (!Number.isInteger(order) || Math.abs(order) > 100_000)
  ) {
    return null;
  }
  return { vocadbId, comment, isFeatured: Boolean(body.isFeatured), order };
}

function revalidateAlbums() {
  revalidateTag("voca-albums");
  revalidatePath("/");
  revalidatePath("/albums");
}

// 목록 조회 (어드민)
export async function GET() {
  if (!(await requireAdmin())) {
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
    const albums = await findAlbumRows(delegate);
    // 어드민 목록에 앨범명·아티스트·커버를 함께 보여주기 위해 메타데이터를 합친다.
    const metaById = new Map(
      (await getVocaAlbums()).map((album) => [album.id, album]),
    );
    return NextResponse.json(
      albums.map((album) => {
        const meta = metaById.get(album.id);
        return meta
          ? {
              ...album,
              name: meta.name,
              artistString: meta.artistString,
              coverUrl: meta.coverUrl,
            }
          : album;
      }),
    );
  } catch (error) {
    console.error("앨범 목록 조회 실패:", error);
    return NextResponse.json(
      { message: "앨범 조회에 실패했습니다." },
      { status: 500 },
    );
  }
}

// 앨범 큐레이션 추가
export async function POST(request: NextRequest) {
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
    const body = await request.json();
    const parsed = parseAlbumBody(body);
    const edit = parseAlbumEditBody(body);
    if (edit && "error" in edit) {
      return NextResponse.json({ message: edit.error }, { status: 400 });
    }
    if (!parsed) {
      return NextResponse.json(
        { message: "VocaDB 앨범 ID는 양의 정수여야 합니다." },
        { status: 400 },
      );
    }
    // 직접 등록은 저장값만으로 표시되므로 제목이 필수다.
    if (parsed.vocadbId === null && !edit?.title) {
      return NextResponse.json(
        { message: "직접 등록 앨범은 제목을 입력해 주세요." },
        { status: 400 },
      );
    }
    let order = parsed.order;
    if (order === undefined) {
      const last = await delegate.findFirst({ orderBy: { order: "desc" } });
      order = (last?.order ?? 0) + 1;
    }
    const baseData = {
      vocadb_id: parsed.vocadbId,
      comment: parsed.comment,
      is_featured: parsed.isFeatured,
      order,
    };
    let album;
    try {
      album = await delegate.create({
        data: { ...baseData, ...(edit ?? {}) },
      });
    } catch (error) {
      // vocadb_id NOT NULL이 남은 DB에서는 직접 등록만 막고 SQL을 안내한다.
      if (parsed.vocadbId === null && isVocadbIdNotNullError(error)) {
        return NextResponse.json(
          {
            message:
              '직접 등록하려면 DB에서 먼저 실행해 주세요: ALTER TABLE "voca_album" ALTER COLUMN "vocadb_id" DROP NOT NULL;',
          },
          { status: 500 },
        );
      }
      // 수정본 컬럼 마이그레이션 전: 값이 있으면 SQL 실행을 안내하고,
      // 값이 없으면 기존 컬럼만으로 등록한다.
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
      album = await delegate.create({ data: baseData });
    }
    revalidateAlbums();
    const albumMeta =
      album.vocadb_id != null
        ? await getVocaDbAlbumName(album.vocadb_id)
        : null;
    const albumLabel =
      album.title ?? albumMeta?.name ?? `VocaDB 앨범 #${album.vocadb_id}`;
    await recordAudit(session.user, wasRevived(album) ? "restore" : "create", "albums", album.id, albumLabel, wasRevived(album) ? "재등록 복구" : null);
    return NextResponse.json(album);
  } catch (error) {
    console.error("앨범 추가 실패:", error);
    // 중복 등록(P2002)은 409로 구분한다. 문구는 기존 안내 유지.
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: "앨범 등록에 실패했습니다. 이미 등록된 앨범인지 확인해 주세요." },
        { status },
      );
    }
    return NextResponse.json(
      { message: "앨범 등록에 실패했습니다. 이미 등록된 앨범인지 확인해 주세요." },
      { status: 500 },
    );
  }
}

// 추천 앨범 순서 일괄 변경 (PATCH)
// 전체 앨범 목록은 최신순·오래된순으로 표시하므로, 순서는 추천 노출 앨범끼리만 조정한다.
export async function PATCH(request: NextRequest) {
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
    const body = await request.json();
    const items = body?.items;
    if (
      !Array.isArray(items) ||
      items.length > 500 ||
      items.some(
        (item) =>
          !item ||
          !Number.isInteger(item.id) ||
          item.id <= 0 ||
          !Number.isInteger(item.order) ||
          item.order < 0 ||
          item.order > 100_000,
      )
    ) {
      return NextResponse.json({ message: "입력값이 올바르지 않습니다." }, { status: 400 });
    }

    // 추천 노출 앨범 전체와 정확히 일치할 때만 저장한다.
    // 조정 중에 추천 노출이 바뀌면 부분 순서가 섞이는 것을 막는다.
    const rows = await findAlbumRows(delegate);
    const featuredIds = new Set(
      rows.filter((row) => row.is_featured).map((row) => row.id),
    );
    const itemIds = items.map((item: { id: number }) => item.id);
    if (
      itemIds.length !== featuredIds.size ||
      new Set(itemIds).size !== itemIds.length ||
      itemIds.some((id: number) => !featuredIds.has(id))
    ) {
      return NextResponse.json(
        {
          message:
            "추천 앨범 목록이 바뀌었습니다. 새로고침 후 다시 시도해 주세요.",
        },
        { status: 400 },
      );
    }

    for (const item of items as Array<{ id: number; order: number }>) {
      await delegate.update({
        where: { id: item.id },
        data: { order: item.order },
      });
    }

    revalidateAlbums();
    await recordAudit(session.user, "update", "albums", null, `추천 앨범 순서 변경 (${items.length}건)`);
    return NextResponse.json({ message: "순서 저장이 완료됐습니다." });
  } catch (error) {
    console.error("앨범 순서 저장 실패:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }

    return NextResponse.json(
      { message: "앨범 순서 수정에 실패했습니다." },
      { status: 500 },
    );
  }
}
