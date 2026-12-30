import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { getCachedSession } from "@/lib/session";
import prisma from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { changedFieldsDetail, recordAudit } from "@/lib/auditLog";
import { deleteReplacedStorageImage } from "@/lib/imageUpload";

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
  const { name, image, bio, favoriteVocaloid, snsUrl } = (body ?? {}) as {
    name?: unknown;
    image?: unknown;
    bio?: unknown;
    favoriteVocaloid?: unknown;
    snsUrl?: unknown;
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
      // 임의 외부 이미지를 프로필로 심지 못하게, 업로드 저장소와
      // 소셜 로그인(구글·네이버) 프로필 호스트만 허용한다.
      const storageHost = process.env.SUPABASE_URL
        ? new URL(process.env.SUPABASE_URL).hostname
        : null;
      const allowedHosts = new Set([
        "lh3.googleusercontent.com",
        "phinf.pstatic.net",
        ...(storageHost ? [storageHost] : []),
      ]);
      if (!allowedHosts.has(url.hostname)) throw new Error("host");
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

  if (
    favoriteVocaloid !== undefined &&
    favoriteVocaloid !== null &&
    (typeof favoriteVocaloid !== "string" || favoriteVocaloid.length > 100)
  ) {
    return NextResponse.json(
      { error: "좋아하는 보컬로이드는 100자 이하로 입력해 주세요." },
      { status: 400 },
    );
  }
  const favoriteValue =
    typeof favoriteVocaloid === "string" && favoriteVocaloid.trim()
      ? favoriteVocaloid.trim()
      : null;

  let snsValue: string | null = null;
  if (snsUrl !== undefined && snsUrl !== null && snsUrl !== "") {
    if (typeof snsUrl !== "string" || snsUrl.length > 2048) {
      return NextResponse.json(
        { error: "SNS 링크가 올바르지 않습니다." },
        { status: 400 },
      );
    }
    try {
      const raw = snsUrl.trim();
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new Error("protocol");
      }
      if (!url.hostname.includes(".")) throw new Error("host");
      snsValue = url.toString();
    } catch {
      return NextResponse.json(
        { error: "SNS 링크가 올바르지 않습니다. 주소를 확인해 주세요." },
        { status: 400 },
      );
    }
  }

  // 감사 로그(바뀐 항목 이름만)와 옛 프로필 이미지 정리용 수정 전 값.
  // 프로필 컬럼 SQL 실행 전이면 조회가 실패할 수 있어 이름·이미지만으로 폴백한다.
  const beforeUser = await prisma.user
    .findUnique({
      where: { id: userId },
      select: {
        name: true,
        image: true,
        bio: true,
        favorite_vocaloid: true,
        sns_url: true,
      },
    })
    .catch(() =>
      prisma.user
        .findUnique({
          where: { id: userId },
          select: { name: true, image: true },
        })
        .then((row: { name: string | null; image: string | null } | null) =>
          row
            ? { ...row, bio: null, favorite_vocaloid: null, sns_url: null }
            : null,
        )
        .catch(() => null),
    );

  const recordProfileAudit = async (after: {
    name: string | null;
    image: string | null;
    bio?: string | null;
    favorite_vocaloid?: string | null;
    sns_url?: string | null;
  }) => {
    // 업로드 자체는 기록하지 않고, 저장될 때 수정 기록에 포함한다.
    await deleteReplacedStorageImage(beforeUser?.image, after.image);
    const details = changedFieldsDetail(beforeUser, after, {
      name: "이름",
      image: "프로필 이미지",
      bio: "소개글",
      favorite_vocaloid: "좋아하는 보컬로이드",
      sns_url: "SNS 링크",
    });
    if (details) {
      await recordAudit(
        session.user,
        "update",
        "users",
        null,
        `${after.name ?? session.user?.name ?? "회원"} · 회원 정보`,
        details,
      );
    }
  };

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        name: name.trim(),
        image: imageValue,
        bio: bioValue,
        favorite_vocaloid: favoriteValue,
        sns_url: snsValue,
      },
      select: {
        name: true,
        email: true,
        image: true,
        role: true,
        bio: true,
        favorite_vocaloid: true,
        sns_url: true,
      },
    });
    await recordProfileAudit(user);
    // 소개 페이지 팀 멤버 캐시 무효화
    revalidateTag("users");
    revalidatePath("/about");
    return NextResponse.json({ user });
  } catch (error) {
    // 프로필 컬럼 SQL 실행 전이면 해당 값 저장은 안내 오류로, 나머지는 저장한다.
    const code = (error as { code?: string })?.code;
    if (code !== "P2022") throw error;
    if (bioValue || favoriteValue || snsValue) {
      return NextResponse.json(
        {
          error:
            "프로필 저장 준비가 아직 안 됐습니다. 관리자에게 문의해 주세요.",
        },
        { status: 500 },
      );
    }
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name: name.trim(), image: imageValue },
      select: { name: true, email: true, image: true, role: true },
    });
    await recordProfileAudit(user);
    revalidateTag("users");
    revalidatePath("/about");
    return NextResponse.json({
      user: { ...user, bio: null, favorite_vocaloid: null, sns_url: null },
    });
  }
}
