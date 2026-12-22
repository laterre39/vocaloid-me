import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { listTrash } from "@/lib/softDelete";
import TrashManagementClient from "@/components/TrashManagementClient";
import AccessDenied from "@/components/AccessDenied";

/** 휴지통은 관리자(ADMIN) 전용이다. */
// 추천곡·앨범 제목 조회(VocaDB) 때문에 서울 리전 고정 (앨범 페이지와 동일).
export const preferredRegion = "icn1";
export default async function TrashManagementPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/auth/signin?callbackUrl=/admin/trash");
  }
  if (session.user.role !== "ADMIN") {
    return <AccessDenied />;
  }

  const { items, unavailable } = await listTrash();

  return (
    <TrashManagementClient initialItems={items} unavailable={unavailable} />
  );
}
