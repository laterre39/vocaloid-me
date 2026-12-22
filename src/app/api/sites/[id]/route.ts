import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";

// 사이트 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, url, show } = body;

    const updatedSite = await prisma.vocaSite.update({
      where: { id: Number(id) },
      data: {
        name,
        url,
        show,
      },
    });

    revalidateTag("voca-sites");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    return NextResponse.json(updatedSite);
  } catch (error) {
    console.error("Error updating site:", error);
    return NextResponse.json({ message: "사이트 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("sites");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;

    await softDeleteResources("sites", [Number(id)], session.user);

    revalidateTag("voca-sites");
    revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신

    return NextResponse.json({ message: "사이트 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting site:", error);
    return NextResponse.json({ message: "사이트 삭제에 실패했습니다." }, { status: 500 });
  }
}
