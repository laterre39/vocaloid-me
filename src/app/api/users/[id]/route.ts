import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import { requirePermission } from "@/lib/adminAuth";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";
import { sanitizePermissions } from "@/lib/permissions";
import {
  prismaErrorMessage,
  prismaErrorStatus,
} from "@/lib/validation";

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
  role: true,
} as const;

// 사용자 역할·기능 권한 변경
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("users");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    if (!id || id.length > 128) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }
    const body = await request.json();
    const { role } = body;
    if (
      body.permissions !== undefined &&
      (!Array.isArray(body.permissions) || body.permissions.length > 20)
    ) {
      return NextResponse.json(
        { message: "권한 값이 올바르지 않습니다." },
        { status: 400 },
      );
    }
    const permissions = sanitizePermissions(body.permissions);

    // 역할 유효성 검사 (USER, ADMIN, STAFF)
    if (!role || !["USER", "ADMIN", "STAFF"].includes(role)) {
      return NextResponse.json({ message: "올바르지 않은 역할입니다." }, { status: 400 });
    }

    // 본인 역할 강등 방지 (관리자 잠금 사고 예방)
    if (id === session.user.id && role !== "ADMIN") {
      return NextResponse.json(
        { message: "본인 역할은 강등할 수 없습니다." },
        { status: 400 },
      );
    }

    // users 권한만 가진 STAFF는 ADMIN을 만들거나 ADMIN 계정을 수정할 수 없다.
    if (session.user.role !== "ADMIN") {
      if (role === "ADMIN") {
        return NextResponse.json(
          { message: "관리자 역할은 관리자만 부여할 수 있습니다." },
          { status: 403 },
        );
      }
      const target = await prisma.user.findUnique({
        where: { id },
        select: { role: true },
      });
      if (!target) {
        return NextResponse.json(
          { message: "항목을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      if (target.role === "ADMIN") {
        return NextResponse.json(
          { message: "관리자 계정은 관리자만 수정할 수 있습니다." },
          { status: 403 },
        );
      }
    }

    const data = {
      role,
      permissions: role === "USER" ? [] : permissions,
    };

    const beforeUser = await prisma.user
      .findUnique({ where: { id }, select: { role: true, permissions: true } })
      .catch(() => null);

    let updatedUser;
    try {
      updatedUser = await prisma.user.update({
        where: { id },
        data,
        select: { ...USER_SELECT, permissions: true },
      });
    } catch (updateError) {
      // 없는 유저(P2025) 등 입력 문제는 폴백으로 가리지 않고 그대로 올린다.
      if (prismaErrorStatus(updateError) !== null) throw updateError;
      // permissions 컬럼 마이그레이션 전: 역할만 반영한다.
      const fallback = await prisma.user.update({
        where: { id },
        data: { role },
        select: USER_SELECT,
      });
      updatedUser = { ...fallback, permissions: data.permissions };
    }

    revalidateTag("users");

    await recordAudit(session.user, "update", "users", null, `${updatedUser.name || updatedUser.email} · 역할 ${updatedUser.role}`, changedFieldsDetail(beforeUser, updatedUser, { role: "역할", permissions: "권한" }));
    return NextResponse.json(updatedUser);
  } catch (error) {
    console.error("Failed to update user role:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "서버 오류가 발생했습니다." }, { status: 500 });
  }
}

// 사용자 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requirePermission("users");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const { id } = await params;
    if (!id || id.length > 128) {
      return NextResponse.json({ message: "잘못된 항목입니다." }, { status: 400 });
    }

    // 본인 계정 삭제 방지
    if (id === session.user.id) {
      return NextResponse.json({ message: "본인 계정은 삭제할 수 없습니다." }, { status: 400 });
    }

    // users 권한만 가진 STAFF는 ADMIN 계정을 삭제할 수 없다.
    if (session.user.role !== "ADMIN") {
      const target = await prisma.user.findUnique({
        where: { id },
        select: { role: true },
      });
      if (!target) {
        return NextResponse.json(
          { message: "항목을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      if (target.role === "ADMIN") {
        return NextResponse.json(
          { message: "관리자 계정은 관리자만 삭제할 수 있습니다." },
          { status: 403 },
        );
      }
    }

    await prisma.user.delete({
      where: { id },
      select: { id: true },
    });

    revalidateTag("users");

    return NextResponse.json({ message: "유저 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Failed to delete user:", error);
    const status = prismaErrorStatus(error);
    if (status) {
      return NextResponse.json(
        { message: prismaErrorMessage(status) },
        { status },
      );
    }
    return NextResponse.json({ message: "서버 오류가 발생했습니다." }, { status: 500 });
  }
}
