import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { parsePromoPopupInput } from "@/lib/promoPopup";
import { requirePermission } from "@/lib/adminAuth";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";
import { deleteReplacedStorageImage } from "@/lib/imageUpload";
import {
  parseIntId,
  prismaErrorMessage,
  prismaErrorStatus,
} from "@/lib/validation";

// 팝업 수정 (켜기/끄기 토글도 전체 필드를 받아 같은 경로로 처리)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requirePermission("promoPopups");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const popupId = parseIntId(id);
    if (popupId === null) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = parsePromoPopupInput(body);
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const beforePopup = await prisma.vocaPromoPopup.findUnique({ where: { id: popupId } });
    const updatedPopup = await prisma.vocaPromoPopup.update({
      where: { id: popupId },
      data: parsed.data,
    });

    revalidateTag("voca-promo-popups");
    revalidatePath("/", "layout");

    await deleteReplacedStorageImage(beforePopup?.image_url, updatedPopup.image_url);
    await recordAudit(session.user, "update", "promoPopups", updatedPopup.id, updatedPopup.title, changedFieldsDetail(beforePopup, updatedPopup, { title: "제목", description: "설명", image_url: "이미지", link_url: "링크", button_label: "버튼 문구", is_active: { label: "노출", toggle: true }, display_scope: "노출 페이지", priority: "우선순위", starts_at: "시작 일시", ends_at: "종료 일시" }));
    return NextResponse.json(updatedPopup);
  } catch (error) {
    console.error("Error updating promo popup:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }

    return NextResponse.json(
      { message: "홍보 팝업 수정에 실패했습니다." },
      { status: 500 },
    );
  }
}
