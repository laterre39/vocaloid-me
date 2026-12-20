import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import { isValidIds } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";

export async function DELETE(request: NextRequest) {
  const session = await requirePermission("users");
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "string")) {
      return NextResponse.json({ message: "IDs array is required" }, { status: 400 });
    }

    // 본인 계정은 삭제 목록에서 제외
    let filteredIds = ids.filter(id => id !== session.user.id);

    // users 권한만 가진 STAFF는 ADMIN 계정을 삭제할 수 없다.
    if (session.user.role !== "ADMIN" && filteredIds.length > 0) {
      const admins = await prisma.user.findMany({
        where: { id: { in: filteredIds }, role: "ADMIN" },
        select: { id: true },
      });
      const adminIds = new Set(admins.map((admin: { id: string }) => admin.id));
      filteredIds = filteredIds.filter((id) => !adminIds.has(id));
    }

    await prisma.user.deleteMany({
      where: {
        id: { in: filteredIds },
      },
    });

    revalidateTag("users");

    return NextResponse.json({ message: "Users deleted successfully" });
  } catch (error) {
    console.error("Error deleting users:", error);
    return NextResponse.json({ message: "Error deleting users" }, { status: 500 });
  }
}
