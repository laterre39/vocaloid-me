import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { isValidIds, prismaErrorMessage, prismaErrorStatus } from "@/lib/validation";
import { parsePromoPopupInput } from "@/lib/promoPopup";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";

async function requireAdmin() {
  return requirePermission("promoPopups");
}

function revalidatePromoPopups() {
  revalidateTag("voca-promo-popups");
  revalidatePath("/", "layout");
}

// 목록 조회 (어드민)
export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const popups = await prisma.vocaPromoPopup.findMany({
      orderBy: [{ priority: "desc" }, { id: "desc" }],
    });
    return NextResponse.json(popups);
  } catch (error) {
    console.error("Error fetching promo popups:", error);
    return NextResponse.json(
      { message: "홍보 팝업 조회에 실패했습니다." },
      { status: 500 },
    );
  }
}

// 팝업 추가
export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = parsePromoPopupInput(body);
    if ("error" in parsed) {
      return NextResponse.json({ message: parsed.error }, { status: 400 });
    }

    const newPopup = await prisma.vocaPromoPopup.create({ data: parsed.data });
    revalidatePromoPopups();
    await recordAudit(session.user, "create", "promoPopups", newPopup.id, newPopup.title);
    return NextResponse.json(newPopup);
  } catch (error) {
    console.error("Error creating promo popup:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }

    return NextResponse.json(
      { message: "홍보 팝업 등록에 실패했습니다." },
      { status: 500 },
    );
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("promoPopups");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const deletedCount = await softDeleteResources("promoPopups", ids, session.user);
    if (deletedCount === 0) {
      return NextResponse.json({ message: "항목을 찾을 수 없습니다." }, { status: 404 });
    }

    revalidatePromoPopups();
    return NextResponse.json({ message: "홍보 팝업 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting promo popups:", error);
    return NextResponse.json(
      { message: "홍보 팝업 삭제에 실패했습니다." },
      { status: 500 },
    );
  }
}
