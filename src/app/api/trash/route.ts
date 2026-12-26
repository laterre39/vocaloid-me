import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { getCachedSession } from "@/lib/session";
import { isValidIds } from "@/lib/validation";
import { hasAnyPermission } from "@/lib/permissions";
import {
  purgeResources,
  restoreResources,
  TrashRestoreForbiddenError,
  type SoftDeleteResource,
} from "@/lib/softDelete";

const SOFT_DELETE_RESOURCES: SoftDeleteResource[] = [
  "picks",
  "classics",
  "playlists",
  "albums",
  "events",
  "news",
  "birthdays",
  "promoPopups",
  "communities",
  "sites",
];

function isSoftDeleteResource(value: unknown): value is SoftDeleteResource {
  return (
    typeof value === "string" &&
    (SOFT_DELETE_RESOURCES as string[]).includes(value)
  );
}

/** 복구·영구 삭제 후 해당 리소스의 공개 캐시를 기존 라우트와 같은 태그·경로로 갱신한다. */
function revalidateResource(resource: SoftDeleteResource) {
  switch (resource) {
    case "picks":
      revalidateTag("voca-picks");
      revalidatePath("/");
      break;
    case "classics":
      revalidateTag("voca-classics");
      revalidatePath("/");
      revalidatePath("/music");
      break;
    case "playlists":
      revalidateTag("voca-playlists");
      revalidateTag("playlist-tracks");
      revalidatePath("/playlists");
      break;
    case "albums":
      revalidateTag("voca-albums");
      revalidatePath("/");
      revalidatePath("/albums");
      break;
    case "events":
      revalidateTag("voca-events");
      revalidatePath("/");
      break;
    case "news":
      revalidateTag("voca-news");
      revalidatePath("/news");
      break;
    case "birthdays":
      revalidateTag("voca-birthdays");
      revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신
      break;
    case "promoPopups":
      revalidateTag("voca-promo-popups");
      revalidatePath("/", "layout");
      break;
    case "communities":
      revalidateTag("voca-communities");
      revalidatePath("/");
      break;
    case "sites":
      revalidateTag("voca-sites");
      revalidatePath("/", "layout"); // 모든 페이지의 푸터 갱신
      break;
  }
}

// 복구 관리 복구는 ADMIN 전부·에디터는 자기가 삭제한 것만, 영구 삭제는 ADMIN 전용
export async function POST(request: NextRequest) {
  const session = await getCachedSession();
  if (!session || !hasAnyPermission(session.user)) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => null);
    const { action, resource, ids } = body ?? {};

    if (action !== "restore" && action !== "purge") {
      return NextResponse.json(
        { message: "올바른 동작을 지정해 주세요." },
        { status: 400 },
      );
    }
    if (action === "purge" && session.user.role !== "ADMIN") {
      return NextResponse.json(
        { message: "영구 삭제는 관리자만 할 수 있습니다." },
        { status: 403 },
      );
    }
    if (!isSoftDeleteResource(resource)) {
      return NextResponse.json(
        { message: "올바른 항목 종류를 지정해 주세요." },
        { status: 400 },
      );
    }
    if (!isValidIds(ids, "int")) {
      return NextResponse.json(
        { message: "처리할 항목을 선택해 주세요." },
        { status: 400 },
      );
    }

    const actor = {
      id: session.user.id,
      name: session.user.name ?? null,
      email: session.user.email ?? null,
      role: session.user.role,
    };
    const count =
      action === "restore"
        ? await restoreResources(resource, ids, actor)
        : await purgeResources(resource, ids, actor);

    if (count === 0) {
      return NextResponse.json(
        { message: "항목을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    revalidateResource(resource);

    return NextResponse.json({
      message:
        action === "restore"
          ? `${count}건을 복구했습니다.`
          : `${count}건을 영구 삭제했습니다.`,
      count,
    });
  } catch (error) {
    if (error instanceof TrashRestoreForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    console.error("Error processing trash action:", error);
    return NextResponse.json(
      { message: "삭제 항목 처리에 실패했습니다." },
      { status: 500 },
    );
  }
}
