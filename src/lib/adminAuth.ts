import { getServerSession, type Session } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  hasAnyPermission,
  hasPermission,
  type AdminPermission,
} from "@/lib/permissions";

/**
 * 해당 기능 권한이 있는 세션만 반환한다. 없으면 null.
 * API 라우트는 null이면 403을 반환하는 패턴으로 쓴다.
 */
export async function requirePermission(
  permission: AdminPermission,
): Promise<Session | null> {
  const session = await getServerSession(authOptions);
  return hasPermission(session?.user, permission) ? session : null;
}

/** 대시보드처럼 권한이 하나라도 있으면 되는 화면용. */
export async function requireAnyPermission(): Promise<Session | null> {
  const session = await getServerSession(authOptions);
  return hasAnyPermission(session?.user) ? session : null;
}
