import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import NaverProvider from "next-auth/providers/naver";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import prisma from "@/lib/prisma";
import { ADMIN_PERMISSIONS, sanitizePermissions } from "@/lib/permissions";
import { sanitizeCallbackUrl } from "@/lib/validation";

/**
 * permissions 컬럼 마이그레이션 전에도 로그인이 깨지지 않도록,
 * 유저 조회는 permissions를 제외한 필드만 select한다.
 * (기본 PrismaAdapter는 전체 스칼라 필드를 조회해 컬럼이 없으면 실패한다.)
 * 권한 배열은 세션 콜백에서 raw 쿼리로 따로 읽고, 조회에 실패하면
 * 권한 없음으로 처리한다 (실패 시 권한이 넓어지는 폴백 금지).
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
    return sanitizePermissions(rows[0]?.permissions ?? []);
  } catch (error) {
    // DB 오류·컬럼 부재 등 조회 실패 시에는 권한을 부여하지 않는다.
    // (예전에는 유저 관리 제외 전 권한으로 폴백해 실패 시 권한이 넓어졌다.)
    console.error("권한 조회 실패 (권한 없음으로 처리):", error);
    return [];
  }
}

export const authOptions: NextAuthOptions = {
  adapter: createAdapter(),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
    NaverProvider({
      clientId: process.env.NAVER_CLIENT_ID ?? "",
      clientSecret: process.env.NAVER_CLIENT_SECRET ?? "",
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
      const whitelisted = await prisma.whiteList.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      });

      // 화이트리스트에 있으면 가입 허용, 없으면 오류 안내 페이지로
      return whitelisted ? true : "/auth/error?error=AccessDenied";
    },
    async redirect({ url, baseUrl }) {
      // 로그인 후 이동은 내부 경로 또는 같은 오리진 URL만 허용한다.
      // //evil.com 같은 프로토콜 상대 URL로 외부로 나가는 것을 막는다.
      if (url.startsWith("/")) return `${baseUrl}${sanitizeCallbackUrl(url, "/")}`;
      try {
        if (new URL(url).origin === baseUrl) return url;
      } catch {
        // 파싱 불가한 URL은 홈으로 보낸다.
      }
      return baseUrl;
    },
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        // 이름·이메일·프로필 이미지는 DB 유저 행이 원본이다.
        // 기본 세션 구성에 기대지 않고 명시적으로 실어, 프로필 수정 후
        // 사이드바·헤더 아바타가 이니셜로 남지 않게 한다.
        session.user.name = user.name;
        session.user.email = user.email;
        session.user.image = user.image;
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
    // 어드민 세션은 기본값 30일보다 짧게 7일로 두고, 하루에 한 번만
    // 만료를 연장해 DB 쓰기를 줄인다.
    maxAge: 7 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
  },
};
