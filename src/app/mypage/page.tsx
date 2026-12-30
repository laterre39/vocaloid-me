import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { MemberProfileClient } from "@/components/MemberProfileClient";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";

export const metadata: Metadata = {
  title: "회원 정보",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "관리자",
  STAFF: "에디터",
  USER: "일반 회원",
};

export default async function MyPage() {
  const session = await getCachedSession();
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/mypage");
  }

  // 프로필 컬럼 SQL 실행 전에도 페이지가 깨지지 않게 폴백한다.
  const user = await prisma.user
    .findUnique({
      where: { id: session.user.id },
      select: {
        name: true,
        email: true,
        image: true,
        role: true,
        bio: true,
        favorite_vocaloid: true,
        sns_url: true,
      },
    })
    .catch(async () => {
      const fallback = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, email: true, image: true, role: true },
      });
      return fallback
        ? { ...fallback, bio: null, favorite_vocaloid: null, sns_url: null }
        : null;
    });
  if (!user) {
    redirect("/auth/signin?callbackUrl=/mypage");
  }

  return (
    <div>
      <PageHeader
        word="MY PAGE"
        title="회원 정보"
        description="이름과 프로필 이미지를 수정할 수 있습니다."
      />
      <MemberProfileClient
        profile={{
          name: user.name ?? "",
          email: user.email ?? "",
          image: user.image,
          roleLabel: ROLE_LABELS[user.role] ?? "일반 회원",
          bio: user.bio ?? "",
          favoriteVocaloid: user.favorite_vocaloid ?? "",
          snsUrl: user.sns_url ?? "",
        }}
      />
    </div>
  );
}
