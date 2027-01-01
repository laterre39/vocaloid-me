import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import PromoPopupManagementClient, {
  type VocaPromoPopup,
} from "@/components/PromoPopupManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "홍보 팝업 관리",
};

export default async function PromoPopupManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "promoPopups")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/promo-popups");
    }
    return <AccessDenied />;
  }

  // 테이블이 아직 운영 DB에 없으면(마이그레이션 전) 빈 목록으로 연다
  let popups: VocaPromoPopup[] = [];
  try {
    popups = await prisma.vocaPromoPopup.findMany({
      orderBy: [{ priority: "desc" }, { id: "desc" }],
    });
  } catch (error) {
    console.error("Error fetching promo popups:", error);
  }

  return <PromoPopupManagementClient initialPopups={popups} />;
}
