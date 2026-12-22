import { prismaBase } from "./prisma";

/**
 * 콘텐츠 삭제/복구/영구 삭제 감사 로그 (voca_audit_log).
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

export type AuditAction = "delete" | "restore" | "purge";

export interface AuditLogEntry {
  id: number;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  resource: string;
  resourceId: number | null;
  label: string | null;
  createdAt: string;
}

type Row = Record<string, unknown>;

interface AuditLogDelegate {
  create: (args: { data: Row }) => Promise<unknown>;
  findMany: (args: Row) => Promise<Row[]>;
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
): Promise<void> {
  try {
    const delegate = getDelegate();
    if (!delegate) return;
    await delegate.create({
      data: {
        actor_id: actor?.id ?? null,
        actor_name: actor?.name ?? null,
        actor_email: actor?.email ?? null,
        action,
        resource,
        resource_id: resourceId ?? null,
        label: label ?? null,
      },
    });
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
    const rows = await delegate.findMany({
      orderBy: { created_at: "desc" },
      take: limit,
    });
    return rows.map(toEntry);
  } catch (error) {
    console.error("[auditLog] 감사 로그 조회 실패", error);
    return [];
  }
}
