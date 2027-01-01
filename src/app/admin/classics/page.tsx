import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import ClassicManagementClient from "@/components/ClassicManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";
import { getClassicDelegate } from "@/services/classicService";
import { getYouTubeVideoMeta } from "@/services/pickService";

export const metadata: Metadata = {
  title: "시즌 랭킹 관리",
};

export default async function ClassicManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "classics")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/classics");
    }
    return <AccessDenied />;
  }

  const delegate = getClassicDelegate();
  let rows: Awaited<ReturnType<NonNullable<typeof delegate>["findMany"]>> = [];
  if (delegate) {
    try {
      rows = await delegate.findMany({
        orderBy: [{ year: "desc" }, { half: "desc" }, { rank: "asc" }],
      });
    } catch (error) {
      // 테이블이 아직 없으면(SQL 미실행) 빈 목록으로 열어 등록 안내를 본다.
      console.error("시즌 랭킹 어드민 조회 실패:", error);
    }
  }

  const classics = await Promise.all(
    rows.map(async (row) => {
      const meta = await getYouTubeVideoMeta(row.video_id);
      const { id, year, half, rank, video_id, is_featured } = row;
      return {
        id,
        year,
        half,
        rank,
        video_id,
        is_featured,
        title: meta?.title ?? null,
        author: meta?.author ?? null,
      };
    }),
  );

  return <ClassicManagementClient initialClassics={classics} />;
}
