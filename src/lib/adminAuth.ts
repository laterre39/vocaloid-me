import type { Session } from "next-auth";
import { getCachedSession } from "@/lib/session";
import { hasPermission, type AdminPermission } from "@/lib/permissions";

/**
 * 해당 기능 권한이 있는 세션만 반환한다. 없으면 null.
 * API 라우트는 null이면 403을 반환하는 패턴으로 쓴다.
 */
export async function requirePermission(
  permission: AdminPermission,
): Promise<Session | null> {
  const session = await getCachedSession();
  return hasPermission(session?.user, permission) ? session : null;
}
