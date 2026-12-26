import { prisma, prismaBase, isDeletedAtColumnMissing } from "./prisma";
import {
  getLatestDeleteActors,
  recordAudits,
  type AuditActor,
} from "./auditLog";
import { getYouTubeVideoMeta } from "@/services/pickService";
import { getVocaDbAlbumName } from "@/services/albumService";

/**
 * 콘텐츠 소프트 삭제/복구/영구 삭제와 복구 관리 조회.
 *
 * 전역 소프트 삭제 주입은 prisma.ts 확장이 담당하고, 이 모듈은
 * 어드민 삭제·복구 관리 화면이 쓰는 명시적 연산과 감사 로그 기록을 맡는다.
 * deleted_at 컬럼이 아직 DB에 없으면 소프트 삭제는 실제 삭제로 폴백하고,
 * 복구 관리 조회는 unavailable: true를 돌려 화면이 SQL 실행 안내를 띄울 수 있게 한다.
 */

export type SoftDeleteResource =
  | "picks"
  | "classics"
  | "playlists"
  | "albums"
  | "events"
  | "news"
  | "birthdays"
  | "promoPopups"
  | "communities"
  | "sites";

export const SOFT_DELETE_RESOURCES: SoftDeleteResource[] = [
  "picks",
  "classics",
  "playlists",
  "albums",
  "events",
  "news",
  "birthdays",
  "promoPopups",
  "communities",
  "sites",
];

export function isSoftDeleteResource(
  value: unknown,
): value is SoftDeleteResource {
  return (
    typeof value === "string" &&
    (SOFT_DELETE_RESOURCES as string[]).includes(value)
  );
}

export const RESOURCE_LABELS: Record<SoftDeleteResource, string> = {
  picks: "추천곡",
  classics: "시즌 랭킹",
  playlists: "플레이리스트",
  albums: "앨범",
  events: "이벤트",
  news: "뉴스",
  birthdays: "생일",
  promoPopups: "홍보 팝업",
  communities: "커뮤니티",
  sites: "사이트",
};

type Row = Record<string, unknown>;

interface ResourceConfig {
  /** Prisma delegate 이름 */
  delegate: string;
  /** 한국어 라벨 */
  label: string;
  /** 행 라벨 추출에 쓰는 필드 */
  labelFields: string[];
  formatLabel: (row: Row) => string;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function fallbackLabel(row: Row, value: string): string {
  return value || `#${String(row.id ?? "")}`;
}

const REGISTRY: Record<SoftDeleteResource, ResourceConfig> = {
  picks: {
    delegate: "vocaPick",
    label: RESOURCE_LABELS.picks,
    labelFields: ["video_id", "comment"],
    formatLabel: (row) => {
      const videoId = text(row.video_id);
      const comment = text(row.comment);
      return fallbackLabel(row, comment ? `${videoId} · ${comment}` : videoId);
    },
  },
  classics: {
    delegate: "vocaClassic",
    label: RESOURCE_LABELS.classics,
    labelFields: ["year", "half", "rank", "video_id"],
    formatLabel: (row) => {
      const period =
        typeof row.year === "number"
          ? `${row.year}년 ${row.half === 2 ? "하반기" : "상반기"} ${String(row.rank ?? "")}위`
          : "";
      const videoId = text(row.video_id);
      return fallbackLabel(row, [period, videoId].filter(Boolean).join(" · "));
    },
  },
  playlists: {
    delegate: "vocaPlaylist",
    label: RESOURCE_LABELS.playlists,
    labelFields: ["name"],
    formatLabel: (row) => fallbackLabel(row, text(row.name)),
  },
  albums: {
    delegate: "vocaAlbum",
    label: RESOURCE_LABELS.albums,
    labelFields: ["title", "vocadb_id"],
    formatLabel: (row) =>
      fallbackLabel(
        row,
        text(row.title) ||
          (row.vocadb_id != null
            ? `VocaDB 앨범 #${String(row.vocadb_id)}`
            : ""),
      ),
  },
  events: {
    delegate: "vocaEvent",
    label: RESOURCE_LABELS.events,
    labelFields: ["name"],
    formatLabel: (row) => fallbackLabel(row, text(row.name)),
  },
  news: {
    delegate: "vocaNews",
    label: RESOURCE_LABELS.news,
    labelFields: ["title_kr", "title_jp"],
    formatLabel: (row) =>
      fallbackLabel(row, text(row.title_kr) || text(row.title_jp)),
  },
  birthdays: {
    delegate: "vocaBirthday",
    label: RESOURCE_LABELS.birthdays,
    labelFields: ["name"],
    formatLabel: (row) => fallbackLabel(row, text(row.name)),
  },
  promoPopups: {
    delegate: "vocaPromoPopup",
    label: RESOURCE_LABELS.promoPopups,
    labelFields: ["title"],
    formatLabel: (row) => fallbackLabel(row, text(row.title)),
  },
  communities: {
    delegate: "vocaCommunity",
    label: RESOURCE_LABELS.communities,
    labelFields: ["name"],
    formatLabel: (row) => fallbackLabel(row, text(row.name)),
  },
  sites: {
    delegate: "vocaSite",
    label: RESOURCE_LABELS.sites,
    labelFields: ["name"],
    formatLabel: (row) => fallbackLabel(row, text(row.name)),
  },
};

interface Delegate {
  findMany: (args: Row) => Promise<Row[]>;
  updateMany: (args: Row) => Promise<{ count: number }>;
  deleteMany: (args: Row) => Promise<{ count: number }>;
}

function getDelegate(client: unknown, resource: SoftDeleteResource): Delegate {
  const delegates = client as Record<string, Delegate>;
  return delegates[REGISTRY[resource].delegate];
}

function labelSelect(
  resource: SoftDeleteResource,
  includeDeletedAt: boolean,
): Row {
  const select: Row = { id: true };
  for (const field of REGISTRY[resource].labelFields) {
    select[field] = true;
  }
  if (includeDeletedAt) select.deleted_at = true;
  return select;
}

/**
 * 라벨 행 조회. 앨범 title 컬럼(수정본 마이그레이션)이 아직 없으면
 * title을 빼고 다시 조회해 삭제·복구가 깨지지 않게 한다.
 */
async function findLabelRows(
  delegate: Delegate,
  resource: SoftDeleteResource,
  args: Row,
  includeDeletedAt: boolean,
): Promise<Row[]> {
  try {
    return await delegate.findMany({
      ...args,
      select: labelSelect(resource, includeDeletedAt),
    });
  } catch (error) {
    if (resource !== "albums") throw error;
    const select = labelSelect(resource, includeDeletedAt);
    delete select.title;
    return delegate.findMany({ ...args, select });
  }
}

function sanitizeIds(ids: number[]): number[] {
  return [...new Set(ids.filter((id) => Number.isInteger(id)))];
}

function rowIds(rows: Row[]): number[] {
  return rows
    .map((row) => row.id)
    .filter((id): id is number => typeof id === "number");
}

/**
 * 추천곡·앨범은 저장된 설명/ID만으로는 무슨 곡·앨범인지 알 수 없어
 * 유튜브/VocaDB 제목으로 라벨을 바꾼다. 조회 실패 시 기존 라벨 유지.
 */
async function enrichLabel(
  resource: SoftDeleteResource,
  row: Row,
): Promise<string> {
  const fallback = REGISTRY[resource].formatLabel(row);
  try {
    if (resource === "picks" || resource === "classics") {
      const videoId = text(row.video_id);
      if (!videoId) return fallback;
      const meta = await getYouTubeVideoMeta(videoId);
      if (!meta?.title) return fallback;
      return resource === "classics"
        ? `${fallback.split(" · ")[0]} · ${meta.title}`
        : meta.title;
    }
    if (resource === "albums" && typeof row.vocadb_id === "number") {
      const meta = await getVocaDbAlbumName(row.vocadb_id);
      return meta?.name ?? fallback;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

async function recordEach(
  actor: AuditActor | null | undefined,
  action: "delete" | "restore" | "purge",
  resource: SoftDeleteResource,
  rows: Row[],
): Promise<void> {
  const labels = await Promise.all(
    rows.map((row) => enrichLabel(resource, row)),
  );
  await recordAudits(
    rows.map((row, index) => ({
      actor,
      action,
      resource,
      resourceId: typeof row.id === "number" ? row.id : null,
      label: labels[index],
    })),
  );
}

/**
 * 활성 행을 소프트 삭제한다. deleted_at 컬럼이 아직 없으면 실제 삭제로 폴백한다.
 * 반환값은 처리 건수.
 */
export async function softDeleteResources(
  resource: SoftDeleteResource,
  ids: number[],
  actor: AuditActor | null | undefined,
): Promise<number> {
  const targetIds = sanitizeIds(ids);
  if (targetIds.length === 0) return 0;

  // 확장 클라이언트로 조회하면 deleted_at: null이 주입돼 활성 행만 잡히고,
  // 컬럼이 없으면 주입 없이 재시도돼 폴백 삭제에 쓸 라벨도 확보된다.
  const rows = await findLabelRows(
    getDelegate(prisma, resource),
    resource,
    { where: { id: { in: targetIds } } },
    false,
  );
  if (rows.length === 0) return 0;
  const idsToDelete = rowIds(rows);

  const deletedAt = new Date();
  try {
    const result = await getDelegate(prisma, resource).updateMany({
      where: { id: { in: idsToDelete } },
      data: { deleted_at: deletedAt },
    });
    // 동시 삭제와 겹치면 조회 행 수와 처리 건수가 다를 수 있어,
    // 이번 삭제 시각이 찍힌 행만 감사 로그에 남긴다.
    let affected = rows;
    if (result.count !== rows.length) {
      const stamped = await getDelegate(prismaBase, resource).findMany({
        where: { id: { in: idsToDelete }, deleted_at: deletedAt },
        select: { id: true },
      });
      const stampedIds = new Set(rowIds(stamped));
      affected = rows.filter(
        (row) => typeof row.id === "number" && stampedIds.has(row.id),
      );
    }
    await recordEach(actor, "delete", resource, affected);
    return result.count;
  } catch (error) {
    if (!isDeletedAtColumnMissing(error)) throw error;
    const result = await getDelegate(prismaBase, resource).deleteMany({
      where: { id: { in: idsToDelete } },
    });
    // 컬럼이 없어 실제로 지워진 경우라 복구 관리 삭제가 아닌 영구 삭제로 남긴다.
    await recordEach(actor, "purge", resource, rows);
    return result.count;
  }
}

/** 남이 삭제한 항목을 에디터가 복구하려 할 때 던진다 (API가 403으로 바꾼다). */
export class TrashRestoreForbiddenError extends Error {
  constructor() {
    super("자기가 삭제한 항목만 복구할 수 있습니다.");
    this.name = "TrashRestoreForbiddenError";
  }
}

/**
 * 복구 관리 행을 복구한다. 반환값은 처리 건수.
 * ADMIN은 전부 복구할 수 있고, 에디터는 감사 로그상 자기가 삭제한 항목만
 * 복구할 수 있다. 삭제 행위자를 모르는 옛 항목은 ADMIN만 복구한다.
 */
export async function restoreResources(
  resource: SoftDeleteResource,
  ids: number[],
  actor: AuditActor | null | undefined,
): Promise<number> {
  const targetIds = sanitizeIds(ids);
  if (targetIds.length === 0) return 0;

  const delegate = getDelegate(prismaBase, resource);
  const rows = await findLabelRows(
    delegate,
    resource,
    { where: { id: { in: targetIds }, deleted_at: { not: null } } },
    false,
  );
  if (rows.length === 0) return 0;

  if (actor?.role !== "ADMIN") {
    const deleteActors = await getLatestDeleteActors(
      rowIds(rows).map((id) => ({ resource, resourceId: id })),
    );
    const forbidden = rowIds(rows).some(
      (id) => deleteActors.get(`${resource}:${id}`)?.id !== actor?.id,
    );
    if (forbidden) throw new TrashRestoreForbiddenError();
  }

  const result = await delegate.updateMany({
    where: { id: { in: rowIds(rows) }, deleted_at: { not: null } },
    data: { deleted_at: null },
  });

  let affected = rows;
  if (result.count !== rows.length) {
    const active = await delegate.findMany({
      where: { id: { in: rowIds(rows) }, deleted_at: null },
      select: { id: true },
    });
    const activeIds = new Set(rowIds(active));
    affected = rows.filter(
      (row) => typeof row.id === "number" && activeIds.has(row.id),
    );
  }
  await recordEach(actor, "restore", resource, affected);
  return result.count;
}

/** 복구 관리 행을 영구 삭제한다. 반환값은 처리 건수. */
export async function purgeResources(
  resource: SoftDeleteResource,
  ids: number[],
  actor: AuditActor | null | undefined,
): Promise<number> {
  const targetIds = sanitizeIds(ids);
  if (targetIds.length === 0) return 0;

  const delegate = getDelegate(prismaBase, resource);
  const rows = await findLabelRows(
    delegate,
    resource,
    { where: { id: { in: targetIds }, deleted_at: { not: null } } },
    false,
  );
  if (rows.length === 0) return 0;

  const result = await delegate.deleteMany({
    where: { id: { in: rowIds(rows) }, deleted_at: { not: null } },
  });

  let affected = rows;
  if (result.count !== rows.length) {
    const remaining = await delegate.findMany({
      where: { id: { in: rowIds(rows) } },
      select: { id: true },
    });
    const remainingIds = new Set(rowIds(remaining));
    affected = rows.filter(
      (row) => typeof row.id === "number" && !remainingIds.has(row.id),
    );
  }
  await recordEach(actor, "purge", resource, affected);
  return result.count;
}

export interface TrashItem {
  resource: SoftDeleteResource;
  resourceLabel: string;
  id: number;
  label: string;
  deletedAt: string;
  /** 삭제한 사람 닉네임 (감사 로그 기준, 모르면 null) */
  deletedBy: string | null;
  /** 현재 사용자가 복구할 수 있는지 (ADMIN 전부, 에디터는 자기가 삭제한 것만) */
  canRestore: boolean;
}

export interface ListTrashResult {
  items: TrashItem[];
  /** deleted_at 컬럼이 없는 테이블이 하나라도 있으면 true (SQL 미실행·부분 적용) */
  unavailable: boolean;
}

/**
 * 10개 테이블의 휴지통 행을 삭제일 최신순으로 모은다.
 * 개별 테이블 실패는 건너뛰되, deleted_at 컬럼 없음이 하나라도 있으면
 * 복구 관리가 불완전하므로 unavailable: true를 돌려준다.
 * 테이블 자체가 없는 경우(voca_news 등)는 복구 관리 대상이 없어 제외한다.
 */
export async function listTrash(
  actor?: AuditActor | null,
): Promise<ListTrashResult> {
  // 테이블 조회와 라벨 보강(유튜브/VocaDB 제목 조회)을 병렬로 돌린다.
  // 순차로 하면 복구 관리 행 수만큼 외부 조회가 직렬로 쌓인다.
  const perResource = await Promise.all(
    SOFT_DELETE_RESOURCES.map(async (resource) => {
      const config = REGISTRY[resource];
      try {
        const rows = await findLabelRows(
          getDelegate(prismaBase, resource),
          resource,
          {
            where: { deleted_at: { not: null } },
            orderBy: { deleted_at: "desc" },
          },
          true,
        );
        const items = await Promise.all(
          rows
            .filter(
              (row): row is Row & { id: number } =>
                typeof row.id === "number",
            )
            .map(async (row): Promise<TrashItem> => {
              const deletedAt = row.deleted_at;
              return {
                resource,
                resourceLabel: config.label,
                id: row.id,
                label: await enrichLabel(resource, row),
                deletedAt:
                  deletedAt instanceof Date
                    ? deletedAt.toISOString()
                    : String(deletedAt ?? ""),
                deletedBy: null,
                canRestore: actor?.role === "ADMIN",
              };
            }),
        );
        return { items, columnMissing: false };
      } catch (error) {
        return {
          items: [] as TrashItem[],
          columnMissing: isDeletedAtColumnMissing(error),
        };
      }
    }),
  );

  const items = perResource.flatMap((result) => result.items);
  items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  // 삭제한 사람 표시와 에디터 복구 권한 판정은 감사 로그 삭제 기록 기준이다.
  // 에디터는 자기가 삭제한 항목만 복구할 수 있다.
  const deleteActors = await getLatestDeleteActors(
    items.map((item) => ({ resource: item.resource, resourceId: item.id })),
  );
  for (const item of items) {
    const deleteActor = deleteActors.get(`${item.resource}:${item.id}`);
    item.deletedBy = deleteActor?.name ?? null;
    if (actor?.role !== "ADMIN") {
      item.canRestore = !!actor?.id && deleteActor?.id === actor.id;
    }
  }
  return {
    items,
    unavailable: perResource.some((result) => result.columnMissing),
  };
}
