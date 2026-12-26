import { prismaBase } from "./prisma";

/**
 * 콘텐츠 생성/수정/삭제/복구/영구 삭제 감사 로그 (voca_audit_log).
 *
 * 테이블이 아직 DB에 없는 상태(마이그레이션 SQL 실행 전)에서도
 * 본 작업이 깨지지 않도록, 기록 실패는 조용히 무시하고 조회 실패는
 * 빈 배열로 돌려준다.
 */

export interface AuditActor {
  id?: string | null;
  name?: string | null;
  email?: string | null;
}

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "purge";

export interface AuditLogEntry {
  id: number;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  resource: string;
  resourceId: number | null;
  label: string | null;
  /** 수정된 항목 이름·토글 상태 (값 전체는 저장하지 않는다) */
  details: string | null;
  createdAt: string;
}

type Row = Record<string, unknown>;

interface AuditLogDelegate {
  create: (args: { data: Row }) => Promise<unknown>;
  createMany: (args: { data: Row[] }) => Promise<unknown>;
  findMany: (args: Row) => Promise<Row[]>;
}

export interface AuditRecord {
  actor: AuditActor | null | undefined;
  action: AuditAction;
  resource: string;
  resourceId: number | null | undefined;
  label: string | null | undefined;
  details?: string | null | undefined;
}

function toData(record: AuditRecord): Row {
  return {
    actor_id: record.actor?.id ?? null,
    actor_name: record.actor?.name ?? null,
    actor_email: record.actor?.email ?? null,
    action: record.action,
    resource: record.resource,
    resource_id: record.resourceId ?? null,
    label: record.label ?? null,
    // details 컬럼 마이그레이션 전에도 기록이 깨지지 않게 값이 있을 때만 넣고,
    // 실패하면 호출부가 details 없이 재시도한다.
    ...(record.details ? { details: record.details } : {}),
  };
}

/** 여러 건을 한 번에 기록한다 (다중 삭제 시 행마다 쿼리하지 않는다). */
export async function recordAudits(records: AuditRecord[]): Promise<void> {
  if (records.length === 0) return;
  try {
    const delegate = getDelegate();
    if (!delegate) return;
    try {
      await delegate.createMany({ data: records.map(toData) });
    } catch {
      // details 컬럼이 아직 없으면 details를 빼고 다시 기록한다.
      await delegate.createMany({
        data: records.map((record) => toData({ ...record, details: null })),
      });
    }
  } catch (error) {
    console.error("[auditLog] 감사 로그 기록 실패", error);
  }
}

function getDelegate(): AuditLogDelegate | null {
  const delegate = (prismaBase as unknown as Record<string, unknown>)
    .vocaAuditLog;
  if (!delegate || typeof delegate !== "object") return null;
  return delegate as AuditLogDelegate;
}

export async function recordAudit(
  actor: AuditActor | null | undefined,
  action: AuditAction,
  resource: string,
  resourceId: number | null | undefined,
  label: string | null | undefined,
  details?: string | null | undefined,
): Promise<void> {
  try {
    const delegate = getDelegate();
    if (!delegate) return;
    try {
      await delegate.create({
        data: toData({ actor, action, resource, resourceId, label, details }),
      });
    } catch {
      await delegate.create({
        data: toData({ actor, action, resource, resourceId, label }),
      });
    }
  } catch (error) {
    console.error("[auditLog] 감사 로그 기록 실패", error);
  }
}

function toEntry(row: Row): AuditLogEntry {
  const createdAt = row.created_at;
  return {
    id: typeof row.id === "number" ? row.id : Number(row.id),
    actorName: typeof row.actor_name === "string" ? row.actor_name : null,
    actorEmail: typeof row.actor_email === "string" ? row.actor_email : null,
    action: typeof row.action === "string" ? row.action : String(row.action ?? ""),
    resource:
      typeof row.resource === "string" ? row.resource : String(row.resource ?? ""),
    resourceId: typeof row.resource_id === "number" ? row.resource_id : null,
    label: typeof row.label === "string" ? row.label : null,
    details: typeof row.details === "string" ? row.details : null,
    createdAt:
      createdAt instanceof Date
        ? createdAt.toISOString()
        : String(createdAt ?? ""),
  };
}

export async function listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
  try {
    const delegate = getDelegate();
    if (!delegate) return [];
    let rows: Row[];
    try {
      rows = await delegate.findMany({
        orderBy: { created_at: "desc" },
        take: limit,
      });
    } catch {
      // details 컬럼 마이그레이션 전: details를 제외하고 조회한다.
      rows = await delegate.findMany({
        orderBy: { created_at: "desc" },
        take: limit,
        select: {
          id: true,
          actor_name: true,
          actor_email: true,
          action: true,
          resource: true,
          resource_id: true,
          label: true,
          created_at: true,
        },
      });
    }
    return rows.map(toEntry);
  } catch (error) {
    console.error("[auditLog] 감사 로그 조회 실패", error);
    return [];
  }
}

/**
 * 수정 전후를 비교해 바뀐 항목 이름만 남긴다 (값 전체는 저장하지 않는다).
 * 토글(boolean) 항목은 바뀐 상태까지 적는다. 예: "제목, 날짜 수정 · 추천 노출 켬"
 */
export function changedFieldsDetail<T extends object>(
  before: T | null | undefined,
  after: T | null | undefined,
  fields: Record<string, string | { label: string; toggle?: boolean }>,
): string | null {
  if (!before || !after) return null;
  const beforeRecord = before as Record<string, unknown>;
  const afterRecord = after as Record<string, unknown>;
  const normalize = (value: unknown): string => {
    if (value === null || value === undefined || value === "") return "";
    if (value instanceof Date) return String(value.getTime());
    if (Array.isArray(value)) return [...value].sort().join(",");
    return String(value);
  };
  const changed: string[] = [];
  const toggles: string[] = [];
  for (const [key, spec] of Object.entries(fields)) {
    if (normalize(beforeRecord[key]) === normalize(afterRecord[key])) continue;
    if (typeof spec === "object" && spec.toggle) {
      toggles.push(`${spec.label} ${afterRecord[key] ? "켬" : "끔"}`);
    } else {
      changed.push(typeof spec === "string" ? spec : spec.label);
    }
  }
  const parts: string[] = [];
  if (changed.length > 0) parts.push(`${changed.join(", ")} 수정`);
  parts.push(...toggles);
  return parts.length > 0 ? parts.join(" · ") : "변경된 항목 없음";
}
