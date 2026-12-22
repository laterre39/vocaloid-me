import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";

// 커뮤니티 수정
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, description, url } = body;

    const updatedCommunity = await prisma.vocaCommunity.update({
      where: { id: Number(id) },
      data: {
        name,
        description,
        url,
      },
    });

    revalidateTag("voca-communities");
    revalidatePath("/");

    return NextResponse.json(updatedCommunity);
  } catch (error) {
    console.error("Error updating community:", error);
    return NextResponse.json({ message: "커뮤니티 수정에 실패했습니다." }, { status: 500 });
  }
}

// 단일 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("communities");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;

    await softDeleteResources("communities", [Number(id)], session.user);

    revalidateTag("voca-communities");
    revalidatePath("/");

    return NextResponse.json({ message: "커뮤니티 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting community:", error);
    return NextResponse.json({ message: "커뮤니티 삭제에 실패했습니다." }, { status: 500 });
  }
}
