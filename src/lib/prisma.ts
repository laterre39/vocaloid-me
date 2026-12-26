import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * 콘텐츠 10개 모델 전역 소프트 삭제.
 *
 * - 조회/집계/수정: where에 deleted_at이 없으면 deleted_at: null을 주입해
 *   소프트 삭제된 행을 기본적으로 숨긴다. 휴지통·복구처럼 삭제된 행을
 *   다뤄야 하면 where에 deleted_at을 명시하면 주입을 건너뛴다.
 * - delete/deleteMany: 실제 삭제 대신 deleted_at = now() 업데이트로 변환한다
 *   (누락 호출 안전망). 영구 삭제는 확장 전 클라이언트인 prismaBase를 쓴다.
 * - upsert: update 데이터에 deleted_at: null을 넣어 소프트 삭제된 행이
 *   재수집되면 되살아난다.
 * - create: unique 충돌(P2002) 시 같은 unique 값을 가진 소프트 삭제 행을
 *   찾아 되살려 반환한다.
 *
 * deleted_at 컬럼이 아직 DB에 없는 상태(마이그레이션 SQL 실행 전)로 코드가
 * 먼저 배포돼도 깨지지 않게 방어한다.
 * - select가 없으면 omit: { deleted_at: true }를 넣어 반환 행 조회가
 *   deleted_at 컬럼을 참조하지 않게 한다 (auth.ts의 select 방어와 같은 취지).
 * - where 주입 때문에 컬럼 없음(P2022) 에러가 나면 주입 없이 재시도하고,
 *   60초간 주입을 생략한다.
 * - delete 변환이 컬럼 없음으로 실패하면 실제 delete로 폴백한다.
 */

const SOFT_DELETE_DELEGATES = new Set([
  "vocaNews",
  "vocaEvent",
  "vocaPick",
  "vocaCommunity",
  "vocaBirthday",
  "vocaSite",
  "vocaPlaylist",
  "vocaAlbum",
  "vocaPromoPopup",
  "vocaClassic",
]);

/** 모델별 unique 필드 (create 충돌 시 소프트 삭제 행을 찾는 키) */
const UNIQUE_FIELDS: Record<string, string[]> = {
  vocaNews: ["external_id"],
  vocaPick: ["video_id"],
  vocaPlaylist: ["playlist_id"],
  vocaAlbum: ["vocadb_id"],
};

type Args = Record<string, unknown>;
type Row = Record<string, unknown>;

interface Delegate {
  findFirst: (args: Args) => Promise<unknown>;
  update: (args: Args) => Promise<unknown>;
  updateMany: (args: Args) => Promise<unknown>;
  delete: (args: Args) => Promise<unknown>;
  deleteMany: (args: Args) => Promise<unknown>;
}

interface OperationParams {
  model?: string;
  operation: string;
  args: Args;
  query: (args: Args) => Promise<unknown>;
}

const COLUMN_MISSING_SKIP_MS = 60_000;
// 테이블별로 따로 기억한다. 일부 테이블만 SQL이 적용된 상태에서
// 전역으로 주입을 끄면, 컬럼이 있는 테이블의 삭제 행까지 노출된다.
const skipInjectionUntil = new Map<string, number>();

function markColumnMissing(delegateName: string): void {
  skipInjectionUntil.set(delegateName, Date.now() + COLUMN_MISSING_SKIP_MS);
}

function injectionSkipped(delegateName: string): boolean {
  return Date.now() < (skipInjectionUntil.get(delegateName) ?? 0);
}

/** deleted_at 컬럼이 DB에 없어서 난 에러인지 판별한다. */
export function isDeletedAtColumnMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { code, message, meta } = error as {
    code?: unknown;
    message?: unknown;
    meta?: { column?: unknown };
  };
  const text = typeof message === "string" ? message : "";
  const column = typeof meta?.column === "string" ? meta.column : "";

  if (code === "P2022") {
    if (column.includes("deleted_at") || text.includes("deleted_at")) {
      return true;
    }
    // Prisma 7 + pg 어댑터는 없는 컬럼명을 알려주지 않는다.
    // meta.column이 "(not available)"이고 메시지도
    // "The column `(not available)` does not exist..."로 온다 (실제 프리뷰
    // 빌드 로그로 확인). 이 함수는 deleted_at을 참조한 쿼리의 실패에만
    // 호출되므로, 컬럼명을 모르는 P2022는 deleted_at 부재로 보고 폴백한다.
    // 다른 컬럼이 원인이라면 폴백 재시도에서도 같은 에러가 그대로 올라온다.
    const columnUnknown =
      column === "" || /not available|unknown/i.test(column);
    const textUnknown = text === "" || text.includes("(not available)");
    return columnUnknown && textUnknown;
  }
  if (code === "42703") {
    return text.includes("deleted_at") || column.includes("deleted_at");
  }
  return (
    text.includes("deleted_at") &&
    /(does not exist|undefined column|unknown column|no such column)/i.test(text)
  );
}

/**
 * 트랜잭션 안에서는 컬럼 없음 에러 뒤 같은 트랜잭션에서 재시도해도
 * 이미 중단된 트랜잭션이라 실패한다. 그 경우 주입 생략이 표시된 뒤
 * 트랜잭션 전체를 한 번 다시 실행하면 주입 없이 성공한다.
 */
export async function runWithSoftDeleteFallback<T>(
  run: () => Promise<T>,
): Promise<T> {
  const before = new Map(skipInjectionUntil);
  try {
    return await run();
  } catch (error) {
    const marked = [...skipInjectionUntil].some(
      ([delegateName, until]) => until > (before.get(delegateName) ?? 0),
    );
    if (!marked) throw error;
    return run();
  }
}

function errorCode(error: unknown): unknown {
  if (!error || typeof error !== "object") return undefined;
  return (error as { code?: unknown }).code;
}

function isRecord(value: unknown): value is Args {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * select가 없을 때 deleted_at을 반환 컬럼에서 제외한다.
 * 컬럼이 아직 없어도 행 조회가 실패하지 않게 하기 위함이며,
 * 호출자가 select/omit으로 deleted_at을 명시한 경우는 건드리지 않는다.
 */
function withOmitDeletedAt(args: Args): Args {
  if (args.select) return args;
  const omit = isRecord(args.omit) ? args.omit : undefined;
  if (omit && "deleted_at" in omit) return args;
  return { ...args, omit: { ...omit, deleted_at: true } };
}

/** where에 deleted_at이 없을 때만 deleted_at: null을 주입한다. */
function injectWhere(
  delegateName: string,
  args: Args,
): { args: Args; injected: boolean } {
  if (injectionSkipped(delegateName)) return { args, injected: false };
  const where = isRecord(args.where) ? args.where : undefined;
  if (where && where.deleted_at !== undefined) return { args, injected: false };
  return {
    args: { ...args, where: { ...where, deleted_at: null } },
    injected: true,
  };
}

/**
 * where 주입을 적용해 실행하고, 주입 때문에 컬럼 없음 에러가 나면
 * 주입 없이 한 번 재시도한다 (omit은 유지해 반환 컬럼도 참조하지 않는다).
 */
async function runWithInjection(
  delegateName: string,
  args: Args,
  query: OperationParams["query"],
  omitDeletedAt: boolean,
): Promise<unknown> {
  const baseArgs = omitDeletedAt ? withOmitDeletedAt(args) : args;
  const { args: injectedArgs, injected } = injectWhere(delegateName, baseArgs);
  try {
    return await query(injectedArgs);
  } catch (error) {
    if (injected && isDeletedAtColumnMissing(error)) {
      markColumnMissing(delegateName);
      // select에 deleted_at이 명시돼 있으면 재시도에서도 컬럼을 참조하므로
      // 그 항목만 빼고 다시 조회한다 (컬럼이 생긴 뒤에는 원래 select대로 온다).
      if (isRecord(baseArgs.select) && "deleted_at" in baseArgs.select) {
        const select = { ...baseArgs.select };
        delete select.deleted_at;
        return query({ ...baseArgs, select });
      }
      return query(baseArgs);
    }
    throw error;
  }
}

const READ_OPERATIONS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
]);

const AGGREGATE_OPERATIONS = new Set(["count", "aggregate", "groupBy"]);

function createSoftDeleteHandler(base: PrismaClient) {
  const delegates = base as unknown as Record<string, Delegate>;

  async function reviveOnCreateConflict(
    delegateName: string,
    args: Args,
    originalError: unknown,
  ): Promise<unknown> {
    const data = isRecord(args.data) ? args.data : undefined;
    const uniqueFields = UNIQUE_FIELDS[delegateName] ?? [];
    if (!data || uniqueFields.length === 0) throw originalError;

    for (const field of uniqueFields) {
      const value = data[field];
      if (typeof value !== "string" && typeof value !== "number") continue;
      try {
        const existing = (await delegates[delegateName].findFirst({
          where: { [field]: value, deleted_at: { not: null } },
          select: { id: true },
        })) as Row | null;
        if (!existing || typeof existing.id !== "number") continue;

        const updateData: Args = { ...data, deleted_at: null };
        delete updateData.id;
        const revived = await delegates[delegateName].update(
          withOmitDeletedAt({
            where: { id: existing.id },
            data: updateData,
            select: args.select,
            include: args.include,
            omit: args.omit,
          }),
        );
        // 재등록으로 휴지통 행이 되살아난 것도 감사 로그에 남긴다.
        // 행위자는 확장 레이어에서 알 수 없어 null로 기록한다.
        const resourceByDelegate: Record<string, string> = {
          vocaNews: "news",
          vocaPick: "picks",
          vocaPlaylist: "playlists",
          vocaAlbum: "albums",
        };
        try {
          const { recordAudit } = await import("./auditLog");
          // 추천곡·앨범은 ID 대신 제목으로 남긴다 (조회 실패 시 ID 표기).
          let label = `${field}=${String(value)} (재등록 복구)`;
          if (delegateName === "vocaPick" && typeof value === "string") {
            const { getYouTubeVideoMeta } = await import(
              "@/services/pickService"
            );
            const meta = await getYouTubeVideoMeta(value);
            if (meta?.title) label = `${meta.title} (재등록 복구)`;
          } else if (
            delegateName === "vocaAlbum" &&
            typeof value === "number"
          ) {
            const { getVocaDbAlbumName } = await import(
              "@/services/albumService"
            );
            const meta = await getVocaDbAlbumName(value);
            if (meta?.name) label = `${meta.name} (재등록 복구)`;
          }
          await recordAudit(
            null,
            "restore",
            resourceByDelegate[delegateName] ?? delegateName,
            existing.id,
            label,
          );
        } catch {
          // 감사 로그 실패가 복구 자체를 실패로 만들지 않는다.
        }
        return revived;
      } catch (reviveError) {
        if (isDeletedAtColumnMissing(reviveError)) markColumnMissing(delegateName);
        throw originalError;
      }
    }
    throw originalError;
  }

  return async function handleOperation({
    model,
    operation,
    args,
    query,
  }: OperationParams): Promise<unknown> {
    // model은 "VocaPick" 형태의 모델명으로 온다. delegate 이름으로 정규화한다.
    const delegateName = model
      ? model.charAt(0).toLowerCase() + model.slice(1)
      : "";
    if (!SOFT_DELETE_DELEGATES.has(delegateName)) return query(args);

    const delegate = delegates[delegateName];
    const safeArgs: Args = isRecord(args) ? args : {};

    if (READ_OPERATIONS.has(operation)) {
      return runWithInjection(delegateName, safeArgs, query, true);
    }

    if (AGGREGATE_OPERATIONS.has(operation)) {
      // count/aggregate의 select는 집계 필드 지정이라 omit을 붙일 수 없다.
      return runWithInjection(delegateName, safeArgs, query, false);
    }

    switch (operation) {
      case "update":
        // 삭제된 행 수정 방지. 복구는 where에 deleted_at을 명시하므로 통과한다.
        return runWithInjection(delegateName, safeArgs, query, true);

      case "updateMany":
        return runWithInjection(delegateName, safeArgs, query, false);

      case "updateManyAndReturn":
        return runWithInjection(delegateName, safeArgs, query, true);

      case "delete": {
        const where = isRecord(safeArgs.where) ? safeArgs.where : {};
        const updateWhere =
          where.deleted_at !== undefined
            ? where
            : { ...where, deleted_at: null };
        try {
          return await delegate.update(
            withOmitDeletedAt({
              ...safeArgs,
              where: updateWhere,
              data: { deleted_at: new Date() },
            }),
          );
        } catch (error) {
          if (!isDeletedAtColumnMissing(error)) throw error;
          markColumnMissing(delegateName);
          // 컬럼이 아직 없으면 기존 동작대로 실제 삭제한다.
          return delegate.delete(withOmitDeletedAt(safeArgs));
        }
      }

      case "deleteMany": {
        const where = isRecord(safeArgs.where) ? safeArgs.where : undefined;
        const updateWhere =
          where && where.deleted_at !== undefined
            ? where
            : { ...where, deleted_at: null };
        try {
          return await delegate.updateMany({
            where: updateWhere,
            data: { deleted_at: new Date() },
          });
        } catch (error) {
          if (!isDeletedAtColumnMissing(error)) throw error;
          markColumnMissing(delegateName);
          return delegate.deleteMany(
            safeArgs.where !== undefined ? { where: safeArgs.where } : {},
          );
        }
      }

      case "create": {
        try {
          return await query(withOmitDeletedAt(safeArgs));
        } catch (error) {
          if (errorCode(error) !== "P2002") throw error;
          return reviveOnCreateConflict(delegateName, safeArgs, error);
        }
      }

      case "createManyAndReturn":
        return query(withOmitDeletedAt(safeArgs));

      case "upsert": {
        const update = isRecord(safeArgs.update) ? safeArgs.update : {};
        const upsertArgs = withOmitDeletedAt({
          ...safeArgs,
          update: { ...update, deleted_at: null },
        });
        try {
          return await query(upsertArgs);
        } catch (error) {
          if (!isDeletedAtColumnMissing(error)) throw error;
          markColumnMissing(delegateName);
          return query(withOmitDeletedAt(safeArgs));
        }
      }

      default:
        return query(safeArgs);
    }
  };
}

const globalForPrisma = globalThis as unknown as {
  prismaBase: PrismaClient | undefined;
  prisma: PrismaClient | undefined;
};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // DB 장애 시 연결 대기가 무한정 매달리지 않게 상한을 둔다.
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
});

// Prisma adapter 생성
const adapter = new PrismaPg(pool);

/** 확장 전 클라이언트. 영구 삭제(purge)처럼 소프트 삭제를 우회할 때 쓴다. */
export const prismaBase: PrismaClient =
  globalForPrisma.prismaBase ??
  new PrismaClient({
    adapter,
    // 쿼리 로그는 파라미터(세션 토큰·이메일 등)를 노출하고 성능 비용도
    // 있어 개발 환경에서만 켠다.
    log:
      process.env.NODE_ENV === "production"
        ? ["error"]
        : ["query", "error", "warn"],
  });

function createExtendedClient(base: PrismaClient): PrismaClient {
  const extended = (
    base as unknown as { $extends: (extension: unknown) => unknown }
  ).$extends({
    name: "soft-delete",
    query: {
      $allModels: {
        $allOperations: createSoftDeleteHandler(base),
      },
    },
  });
  // 기존 import 호환을 위해 PrismaClient 타입으로 캐스팅한다.
  return extended as PrismaClient;
}

export const prisma: PrismaClient =
  globalForPrisma.prismaBase && globalForPrisma.prisma
    ? globalForPrisma.prisma
    : createExtendedClient(prismaBase);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaBase = prismaBase;
  globalForPrisma.prisma = prisma;
}

export default prisma;
