import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import {
  isEmail,
  isOptionalBoundedString,
  isValidIds,
  TEXT_LIMITS,
} from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { recordAudit } from "@/lib/auditLog";

// 목록 조회
export async function GET() {
  const session = await requirePermission("users");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const whitelist = await prisma.whiteList.findMany({
      orderBy: { id: 'desc' },
    });
    return NextResponse.json(whitelist);
  } catch (error) {
    console.error("Error fetching whitelist:", error);
    return NextResponse.json({ message: "화이트리스트 조회에 실패했습니다." }, { status: 500 });
  }
}

// 이메일 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("users");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { email, memo } = body;

    if (!email) {
      return NextResponse.json({ message: "이메일을 입력해주세요." }, { status: 400 });
    }
    if (!isEmail(email)) {
      return NextResponse.json({ message: "올바른 이메일 형식이 아닙니다." }, { status: 400 });
    }
    if (!isOptionalBoundedString(memo, TEXT_LIMITS.memo)) {
      return NextResponse.json({ message: "메모가 너무 깁니다." }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await prisma.whiteList.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { message: "이미 등록된 이메일입니다." },
        { status: 409 },
      );
    }

    const newEntry = await prisma.whiteList.create({
      data: {
        email: normalizedEmail,
        memo,
      },
    });

    revalidateTag("whitelist");

    await recordAudit(session.user, "create", "whitelist", newEntry.id, newEntry.email);
    return NextResponse.json(newEntry);
  } catch (error) {
    console.error("Error creating whitelist entry:", error);
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "이미 등록된 이메일입니다." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { message: "화이트리스트 추가에 실패했습니다." },
      { status: 500 },
    );
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("users");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    const { count } = await prisma.whiteList.deleteMany({
      where: {
        id: { in: ids },
      },
    });
    if (count === 0) {
      return NextResponse.json(
        { message: "항목을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    revalidateTag("whitelist");

    return NextResponse.json({ message: "화이트리스트 항목 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting whitelist entries:", error);
    return NextResponse.json({ message: "화이트리스트 항목 삭제에 실패했습니다." }, { status: 500 });
  }
}
