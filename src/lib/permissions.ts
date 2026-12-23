/**
 * 어드민 기능별 권한 정의 (클라이언트·서버 공용).
 * ADMIN은 배열과 무관하게 전권, STAFF는 permissions 배열에 있는 기능만,
 * USER는 권한이 없다.
 */

export const ADMIN_PERMISSIONS = [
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
  "users",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<AdminPermission, string> = {
  picks: "추천곡",
  classics: "명곡 랭킹",
  playlists: "플레이리스트",
  albums: "앨범",
  events: "이벤트",
  news: "뉴스",
  birthdays: "생일",
  promoPopups: "홍보 팝업",
  communities: "커뮤니티",
  sites: "사이트",
  users: "유저",
};

/** 유저 관리 화면 프리셋 버튼용 묶음 (DB에는 개별 권한만 저장한다). */
export const PERMISSION_PRESETS: Array<{
  label: string;
  permissions: AdminPermission[];
}> = [
  { label: "전체", permissions: [...ADMIN_PERMISSIONS] },
  {
    label: "콘텐츠만",
    permissions: [
      "picks",
      "classics",
      "playlists",
      "albums",
      "events",
      "news",
      "birthdays",
      "promoPopups",
    ],
  },
  { label: "링크만", permissions: ["communities", "sites"] },
];

export interface PermissionUser {
  role?: string | null;
  permissions?: string[] | null;
}

function isAdminPermission(value: unknown): value is AdminPermission {
  return (
    typeof value === "string" &&
    (ADMIN_PERMISSIONS as readonly string[]).includes(value)
  );
}

/** 입력 배열에서 유효한 권한만 중복 없이 추린다. */
export function sanitizePermissions(value: unknown): AdminPermission[] {
  if (!Array.isArray(value)) return [];
  return ADMIN_PERMISSIONS.filter((permission) => value.includes(permission));
}

export function hasPermission(
  user: PermissionUser | null | undefined,
  permission: AdminPermission,
): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role !== "STAFF") return false;
  return (user.permissions ?? []).includes(permission);
}

/** 대시보드 접근 조건: 권한이 하나라도 있으면 된다. */
export function hasAnyPermission(
  user: PermissionUser | null | undefined,
): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role !== "STAFF") return false;
  return (user.permissions ?? []).some(isAdminPermission);
}

/** 실제로 행사할 수 있는 권한 목록 (ADMIN은 전체). */
export function effectivePermissions(
  user: PermissionUser | null | undefined,
): AdminPermission[] {
  if (!user) return [];
  if (user.role === "ADMIN") return [...ADMIN_PERMISSIONS];
  if (user.role !== "STAFF") return [];
  return sanitizePermissions(user.permissions ?? []);
}
