import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import { listTrash } from "@/lib/softDelete";
import TrashManagementClient from "@/components/TrashManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasAnyPermission } from "@/lib/permissions";

/** 휴지통은 권한이 하나라도 있는 에디터도 보고 복구할 수 있다. 영구 삭제만 ADMIN 전용. */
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

  const { items, unavailable } = await listTrash();

  return (
    <TrashManagementClient
      initialItems={items}
      unavailable={unavailable}
      canPurge={session.user.role === "ADMIN"}
    />
  );
}
