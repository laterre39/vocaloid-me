import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import PickManagementClient from "@/components/PickManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";
import { getYouTubeVideoMeta } from "@/services/pickService";

export const metadata: Metadata = {
  title: "추천곡 관리",
};

export default async function PickManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "picks")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/picks");
    }
    return <AccessDenied />;
  }

  const rows = await prisma.vocaPick.findMany({
    orderBy: { id: 'desc' },
  });

  // 설명만으로는 무슨 곡인지 알 수 없어 유튜브 제목·채널명을 함께 내려준다.
  // 조회 실패한 곡은 제목 없이 ID로 표시된다.
  const picks = await Promise.all(
    rows.map(
      async (pick: {
        id: number;
        video_id: string;
        comment: string | null;
      }) => {
        const meta = await getYouTubeVideoMeta(pick.video_id);
        return {
          ...pick,
          title: meta?.title ?? null,
          author: meta?.author ?? null,
        };
      },
    ),
  );

  return <PickManagementClient initialPicks={picks} />;
}
