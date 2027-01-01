import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import { listTrash } from "@/lib/softDelete";
import TrashManagementClient from "@/components/TrashManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasAnyPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "복구 관리",
};

/** 복구 관리는 에디터도 볼 수 있다. 복구는 ADMIN 전부·에디터는 자기가 삭제한 것만, 영구 삭제는 ADMIN 전용. */
// 추천곡·앨범 제목 조회(VocaDB) 때문에 서울 리전 고정 (앨범 페이지와 동일).
export const preferredRegion = "icn1";
export default async function TrashManagementPage() {
  const session = await getCachedSession();

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/trash");
  }
  if (!hasAnyPermission(session.user)) {
    return <AccessDenied />;
  }

  const { items, unavailable } = await listTrash(session.user);

  return (
    <TrashManagementClient
      initialItems={items}
      unavailable={unavailable}
      canPurge={session.user.role === "ADMIN"}
    />
  );
}
