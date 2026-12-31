import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { AdminPageHead } from "@/components/admin/AdminUI";
import { MemberProfileClient } from "@/components/MemberProfileClient";
import { getCachedSession } from "@/lib/session";
import { isMissingColumnError } from "@/lib/prismaError";
import prisma from "@/lib/prisma";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "관리자",
  STAFF: "에디터",
  USER: "일반 회원",
};

/**
 * 회원 정보 본문. 사이트(/mypage)와 어드민(/admin/mypage)이 공유한다.
 * 어드민에서 진입하면 어드민 셸(사이드바)이 유지되고,
 * 사이트에서 진입하면 사이트 헤더·푸터가 유지된다.
 */
export async function MemberProfileSection({
  variant,
}: {
  variant: "site" | "admin";
}) {
  const callbackUrl = variant === "admin" ? "/admin/mypage" : "/mypage";
  const session = await getCachedSession();
  if (!session?.user?.id) {
    redirect(`/auth/signin?callbackUrl=${callbackUrl}`);
  }

  // 프로필 컬럼 SQL 실행 전(P2022)에만 폴백한다. 일시 장애까지
  // 빈 소개글로 받으면 그대로 저장해 기존 소개글을 지울 수 있다.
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
    .catch(async (error: unknown) => {
      if (!isMissingColumnError(error)) throw error;
      const fallback = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, email: true, image: true, role: true },
      });
      return fallback
        ? { ...fallback, bio: null, favorite_vocaloid: null, sns_url: null }
        : null;
    });
  if (!user) {
    redirect(`/auth/signin?callbackUrl=${callbackUrl}`);
  }

  return (
    <div>
      {variant === "admin" ? (
        <AdminPageHead
          title="회원 정보"
          description="이름과 프로필 이미지를 수정할 수 있습니다."
        />
      ) : (
        <PageHeader
          word="MY PAGE"
          title="회원 정보"
          description="이름과 프로필 이미지를 수정할 수 있습니다."
        />
      )}
      <MemberProfileClient
        align="center"
        showLogout={variant === "site"}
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
