import prisma from "@/lib/prisma";
import { isMissingColumnError } from "@/lib/prismaError";
import { unstable_cache } from "next/cache";
import { assertNonEmpty } from "@/lib/emptyCacheResult";

export interface TeamMember {
  id: string;
  name: string;
  image: string | null;
  bio: string | null;
  favoriteVocaloid: string | null;
  snsUrl: string | null;
  role: string;
  roleLabel: string;
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Admin",
  STAFF: "Editor",
};

/** 팀 수장 개발자 계정(laterre.me 지메일)은 역할과 무관하게 항상 이 직책으로 표시한다. */
function isTeamLeader(email: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const [local, domain] = normalized.split("@");
  return normalized.includes("laterre.me") || (domain === "gmail.com" && local.startsWith("laterre"));
}

function roleLabel(role: string, email: string | null): string {
  if (isTeamLeader(email)) return "Team Leader · Developer";
  return ROLE_LABELS[role] ?? "Editor";
}

/**
 * 소개 페이지 팀 멤버: 관리자·에디터(권한 보유자) 유저를 회원 정보 DB에서 불러온다.
 * 프로필 컬럼 SQL 실행 전(P2022)에만 기본 필드 폴백을 쓴다.
 * 연결 타임아웃 등 일시 장애는 throw해 기존 캐시가 유지되고,
 * 소개글 없는 열화 결과가 새 캐시로 교체되지 않게 한다.
 * 캐시 태그 'users'는 어드민 유저 변경·회원 정보 수정 시 무효화된다.
 */
export const getTeamMembers = unstable_cache(
  async (): Promise<TeamMember[]> => {
    const where = {
      OR: [{ role: "ADMIN" }, { role: "STAFF", permissions: { isEmpty: false } }],
    };
    const rows = await prisma.user
      .findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          bio: true,
          favorite_vocaloid: true,
          sns_url: true,
          role: true,
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      })
      .catch(async (error: unknown) => {
        if (!isMissingColumnError(error)) throw error;
        const fallback = await prisma.user.findMany({
          where,
          select: { id: true, name: true, email: true, image: true, role: true },
          orderBy: [{ role: "asc" }, { name: "asc" }],
        });
        return fallback.map((row) => ({
          ...row,
          bio: null,
          favorite_vocaloid: null,
          sns_url: null,
        }));
      });

    return assertNonEmpty(
      rows
        .filter((row) => row.name?.trim())
        .map((row) => ({
        id: row.id,
        name: row.name!.trim(),
        image: row.image,
        bio: row.bio,
        favoriteVocaloid: row.favorite_vocaloid,
        snsUrl: row.sns_url,
          role: row.role,
          roleLabel: roleLabel(row.role, row.email),
        })),
      "team-members",
    );
  },
  // v4: 빈 목록도 캐시하지 않는다.
  ["team-members-list-v4"],
  { revalidate: false, tags: ["users"] }, // DB 데이터: 어드민 수정 시 무효화로만 갱신
);
