import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import NaverProvider from "next-auth/providers/naver";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import prisma from "@/lib/prisma";
import { ADMIN_PERMISSIONS } from "@/lib/permissions";

/**
 * permissions 컬럼 마이그레이션 전에도 로그인이 깨지지 않도록,
 * 유저 조회는 permissions를 제외한 필드만 select한다.
 * (기본 PrismaAdapter는 전체 스칼라 필드를 조회해 컬럼이 없으면 실패한다.)
 * 권한 배열은 세션 콜백에서 raw 쿼리로 따로 읽고, 실패하면
 * 마이그레이션 전 동작(STAFF는 유저 관리 제외 전 기능)으로 폴백한다.
 */
const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  role: true,
} as const;

type SelectedUser = {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: Date | null;
  image: string | null;
  role: string;
};

// AdapterUser.email은 string이라 nullable인 DB email을 변환한다.
function toAdapterUser(user: SelectedUser): AdapterUser & { role: string } {
  return { ...user, email: user.email ?? "" };
}

function toAdapterUserOrNull(
  user: SelectedUser | null,
): (AdapterUser & { role: string }) | null {
  return user ? toAdapterUser(user) : null;
}

function createAdapter(): Adapter {
  const base = PrismaAdapter(prisma);
  return {
    ...base,
    createUser: (data: Parameters<NonNullable<Adapter["createUser"]>>[0]) =>
      prisma.user
        .create({
          data: { ...data, email: data.email?.trim().toLowerCase() },
          select: USER_SELECT,
        })
        .then(toAdapterUser),
    getUser: (id: string) =>
      prisma.user.findUnique({ where: { id }, select: USER_SELECT }).then(toAdapterUserOrNull),
    getUserByEmail: (email: string) =>
      prisma.user
        .findFirst({
          where: { email: { equals: email.trim(), mode: "insensitive" } },
          select: USER_SELECT,
        })
        .then(toAdapterUserOrNull),
    getUserByAccount: async ({ provider, providerAccountId }) => {
      const account = await prisma.account.findUnique({
        where: {
          provider_providerAccountId: { provider, providerAccountId },
        },
        select: { user: { select: USER_SELECT } },
      });
      return toAdapterUserOrNull(account?.user ?? null);
    },
    updateUser: ({ id, ...data }: Parameters<NonNullable<Adapter["updateUser"]>>[0]) =>
      prisma.user.update({ where: { id }, data, select: USER_SELECT }).then(toAdapterUser),
    deleteUser: async (id: string): Promise<void> => {
      await prisma.user.delete({ where: { id }, select: { id: true } });
    },
    getSessionAndUser: async (sessionToken: string) => {
      const sessionAndUser = await prisma.session.findUnique({
        where: { sessionToken },
        include: { user: { select: USER_SELECT } },
      });
      if (!sessionAndUser) return null;
      const { user, ...session } = sessionAndUser;
      return { user: toAdapterUser(user), session };
    },
  };
}

async function loadPermissions(userId: string, role: string): Promise<string[]> {
  if (role === "ADMIN") return [...ADMIN_PERMISSIONS];
  if (role !== "STAFF") return [];
  try {
    const rows = await prisma.$queryRaw<Array<{ permissions: string[] | null }>>`
      SELECT "permissions" FROM "auth_user" WHERE "id" = ${userId}
    `;
    return rows[0]?.permissions ?? [];
  } catch {
    // permissions 컬럼이 아직 없는 경우: 기존 동작 유지 (유저 관리 제외)
    return ADMIN_PERMISSIONS.filter((permission) => permission !== "users");
  }
}

export const authOptions: NextAuthOptions = {
  adapter: createAdapter(),
  providers: [
    // 같은 이메일의 다른 프로바이더 계정 연결 허용.
    // 신규 가입 자체가 화이트리스트 이메일로 제한되고, Google·네이버 모두
    // 본인 인증된 계정의 이메일을 제공하므로 같은 이메일이면 동일인으로 본다.
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      allowDangerousEmailAccountLinking: true,
    }),
    NaverProvider({
      clientId: process.env.NAVER_CLIENT_ID ?? "",
      clientSecret: process.env.NAVER_CLIENT_SECRET ?? "",
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      // 이메일이 없는 경우 (네이버 이메일 제공 동의 거부 등) 전용 안내로
      if (!user.email) return "/auth/error?error=NoEmail";

      // 화이트리스트는 소문자로 저장되므로 조회도 정규화한다
      const email = user.email.trim().toLowerCase();

      // 이미 가입된 사용자인지 확인 (기존 대소문자 혼합 저장분 포함)
      const existingUser = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      });

      // 이미 가입된 사용자는 로그인 허용
      if (existingUser) return true;

      // 신규 가입 시 화이트리스트 체크
      const whitelisted = await prisma.whiteList.findUnique({
        where: { email },
      });

      // 화이트리스트에 있으면 가입 허용, 없으면 차단
      return !!whitelisted;
    },
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        session.user.role = user.role;
        session.user.permissions = await loadPermissions(user.id, user.role);
      }
      return session;
    },
  },
  pages: {
    signIn: '/auth/signin',
    error: '/auth/error',
  },
  session: {
    strategy: "database",
  },
};
