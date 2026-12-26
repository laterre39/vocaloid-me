import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";

// 뉴스 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("news");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { category, date, url, title_jp, title_kr } = body;

    const updatedNews = await prisma.vocaNews.update({
      where: { id: Number(id) },
      data: {
        category,
        date: new Date(date),
        url,
        title_jp,
        title_kr,
      },
    });

    revalidateTag("voca-news");
    revalidatePath("/news");

    await recordAudit(session.user, "update", "news", updatedNews.id, updatedNews.title_kr || updatedNews.title_jp);
    return NextResponse.json(updatedNews);
  } catch (error) {
    console.error("Error updating news:", error);
    return NextResponse.json({ message: "뉴스 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("news");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;

    await softDeleteResources("news", [Number(id)], session.user);

    revalidateTag("voca-news");
    revalidatePath("/news");

    return NextResponse.json({ message: "뉴스 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting news:", error);
    return NextResponse.json({ message: "뉴스 삭제에 실패했습니다." }, { status: 500 });
  }
}
