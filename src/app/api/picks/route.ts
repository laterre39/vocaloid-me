import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import { isValidIds, normalizeYouTubeVideoId } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";

// 목록 조회
export async function GET() {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
  }

  try {
    const picks = await prisma.vocaPick.findMany({
      orderBy: { id: 'desc' },
    });
    return NextResponse.json(picks);
  } catch (error) {
    console.error("Error fetching picks:", error);
    return NextResponse.json({ message: "Error fetching picks" }, { status: 500 });
  }
}

// 영상 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { videoId, comment } = body;

    if (!videoId) {
      return NextResponse.json({ message: "Video ID is required" }, { status: 400 });
    }
    const normalizedVideoId = normalizeYouTubeVideoId(videoId);
    if (!normalizedVideoId) {
      return NextResponse.json({ message: "Invalid video ID" }, { status: 400 });
    }

    const newPick = await prisma.vocaPick.create({
      data: {
        video_id: normalizedVideoId,
        comment: comment,
      },
    });

    // 데이터 캐시와 메인 페이지 캐시를 모두 갱신
    revalidateTag("voca-picks");
    revalidatePath("/");

    return NextResponse.json(newPick);
  } catch (error) {
    console.error("Error creating pick:", error);
    return NextResponse.json({ message: "Error creating pick" }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("picks");
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "IDs array is required" }, { status: 400 });
    }

    await prisma.vocaPick.deleteMany({
      where: {
        id: { in: ids },
      },
    });

    // 데이터 캐시와 메인 페이지 캐시를 모두 갱신
    revalidateTag("voca-picks");
    revalidatePath("/");

    return NextResponse.json({ message: "Picks deleted successfully" });
  } catch (error) {
    console.error("Error deleting picks:", error);
    return NextResponse.json({ message: "Error deleting picks" }, { status: 500 });
  }
}
