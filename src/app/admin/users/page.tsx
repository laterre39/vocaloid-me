import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import UserManagementClient from "@/components/UserManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { ADMIN_PERMISSIONS, hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "유저 관리",
};

// 이 페이지는 항상 최신 데이터를 불러오도록 설정 (캐시 끄기)
export const dynamic = 'force-dynamic';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
  role: true,
} as const;

export default async function UserManagementPage() {
  const session = await getCachedSession();

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/users");
  }

  if (!hasPermission(session.user, "users")) {
    return <AccessDenied />;
  }

  // permissions 컬럼 마이그레이션 전에도 깨지지 않도록 폴백한다.
  const loadUsers = async () => {
    try {
      const users = await prisma.user.findMany({
        orderBy: { name: 'asc' },
        select: { ...USER_SELECT, permissions: true },
      });
      return users.map((user: (typeof users)[number]) => ({
        ...user,
        permissions: user.permissions ?? [],
      }));
    } catch {
      const users = await prisma.user.findMany({
        orderBy: { name: 'asc' },
        select: USER_SELECT,
      });
      // 마이그레이션 전 동작: STAFF는 유저 관리 제외 전 기능
      return users.map((user: (typeof users)[number]) => ({
        ...user,
        permissions:
          user.role === "STAFF"
            ? ADMIN_PERMISSIONS.filter((permission) => permission !== "users")
            : [],
      }));
    }
  };

  const [users, whitelist] = await Promise.all([
    loadUsers(),
    prisma.whiteList.findMany({ orderBy: { id: 'desc' } }),
  ]);

  return (
    <UserManagementClient
      initialUsers={users}
      initialWhitelist={whitelist}
      currentUserId={session.user.id}
      currentUserRole={session.user.role}
    />
  );
}
