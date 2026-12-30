import { NextResponse } from "next/server";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

/** 본인 회원 정보 수정. 이름·프로필 이미지만 바꾸고 이메일·역할·권한은 받지 않는다. */
export async function PATCH(request: Request) {
  const rate = checkRateLimit(request, "member-profile", 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요." },
      { status: 429 },
    );
  }
  const session = await getCachedSession();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const { name, image, bio } = (body ?? {}) as {
    name?: unknown;
    image?: unknown;
    bio?: unknown;
  };

  if (typeof name !== "string" || !name.trim() || name.trim().length > 50) {
    return NextResponse.json(
      { error: "이름은 1~50자로 입력해 주세요." },
      { status: 400 },
    );
  }
  let imageValue: string | null = null;
  if (image !== null && image !== undefined && image !== "") {
    if (typeof image !== "string" || image.length > 2048) {
      return NextResponse.json({ error: "프로필 이미지가 올바르지 않습니다." }, { status: 400 });
    }
    try {
      const url = new URL(image);
      if (url.protocol !== "https:") throw new Error("protocol");
      imageValue = url.toString();
    } catch {
      return NextResponse.json({ error: "프로필 이미지가 올바르지 않습니다." }, { status: 400 });
    }
  }

  if (bio !== undefined && bio !== null && (typeof bio !== "string" || bio.length > 500)) {
    return NextResponse.json(
      { error: "소개글은 500자 이하로 입력해 주세요." },
      { status: 400 },
    );
  }
  const bioValue =
    typeof bio === "string" && bio.trim() ? bio.trim() : null;

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name: name.trim(), image: imageValue, bio: bioValue },
      select: { name: true, email: true, image: true, role: true, bio: true },
    });
    return NextResponse.json({ user });
  } catch (error) {
    // bio 컬럼 SQL 실행 전이면 소개글 저장은 안내 오류로, 나머지는 저장한다.
    const code = (error as { code?: string })?.code;
    if (code !== "P2022") throw error;
    if (bioValue) {
      return NextResponse.json(
        {
          error:
            "소개글 저장 준비가 아직 안 됐습니다. 관리자에게 문의해 주세요.",
        },
        { status: 500 },
      );
    }
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name: name.trim(), image: imageValue },
      select: { name: true, email: true, image: true, role: true },
    });
    return NextResponse.json({ user: { ...user, bio: null } });
  }
}
