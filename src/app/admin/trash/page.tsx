import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { listTrash } from "@/lib/softDelete";
import TrashManagementClient from "@/components/TrashManagementClient";
import AccessDenied from "@/components/AccessDenied";

/** 휴지통은 관리자(ADMIN) 전용이다. */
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
