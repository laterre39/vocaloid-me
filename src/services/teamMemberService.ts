import prisma from "@/lib/prisma";
import { unstable_cache } from "next/cache";
import { PERMISSION_LABELS, effectivePermissions } from "@/lib/permissions";

export interface TeamMember {
  id: string;
  name: string;
  image: string | null;
  bio: string | null;
  favoriteVocaloid: string | null;
  snsUrl: string | null;
  role: string;
  roleLabel: string;
  /** 담당 분야 라벨. ADMIN은 전체 관리로 축약한다. */
  areas: string[];
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "관리자",
  STAFF: "에디터",
};

/**
 * 소개 페이지 팀 멤버: 관리자·에디터(권한 보유자) 유저를 회원 정보 DB에서 불러온다.
 * 프로필 컬럼 SQL 실행 전에도 페이지가 깨지지 않게 폴백한다.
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
          image: true,
          bio: true,
          favorite_vocaloid: true,
          sns_url: true,
          role: true,
          permissions: true,
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      })
      .catch(async () => {
        const fallback = await prisma.user.findMany({
          where,
          select: { id: true, name: true, image: true, role: true, permissions: true },
          orderBy: [{ role: "asc" }, { name: "asc" }],
        });
        return fallback.map((row) => ({
          ...row,
          bio: null,
          favorite_vocaloid: null,
          sns_url: null,
        }));
      });

    return rows
      .filter((row) => row.name?.trim())
      .map((row) => ({
        id: row.id,
        name: row.name!.trim(),
        image: row.image,
        bio: row.bio,
        favoriteVocaloid: row.favorite_vocaloid,
        snsUrl: row.sns_url,
        role: row.role,
        roleLabel: ROLE_LABELS[row.role] ?? "에디터",
        areas:
          row.role === "ADMIN"
            ? ["전체 관리"]
            : effectivePermissions(row).map((permission) => PERMISSION_LABELS[permission]),
      }));
  },
  ["team-members-list-v2"],
  { revalidate: 21600, tags: ["users"] },
);
