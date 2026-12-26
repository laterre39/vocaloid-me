import { NextRequest, NextResponse } from "next/server";
import prisma, { wasRevived } from "@/lib/prisma";
import { revalidateTag, revalidatePath } from "next/cache";
import crypto from 'crypto';
import { isValidIds } from "@/lib/validation";
import { requirePermission } from "@/lib/adminAuth";
import { softDeleteResources } from "@/lib/softDelete";
import { recordAudit } from "@/lib/auditLog";

// 목록 조회
export async function GET() {
  const session = await requirePermission("news");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const news = await prisma.vocaNews.findMany({
      orderBy: { date: 'desc' },
    });
    return NextResponse.json(news);
  } catch (error) {
    console.error("Error fetching news:", error);
    return NextResponse.json({ message: "뉴스 조회에 실패했습니다." }, { status: 500 });
  }
}

// 뉴스 추가
export async function POST(request: NextRequest) {
  const session = await requirePermission("news");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { category, date, url, title_jp, title_kr } = body;

    if (!category || !date || !url || !title_jp) {
      return NextResponse.json({ message: "필수 항목을 입력해 주세요." }, { status: 400 });
    }

    // external_id 생성 (날짜 + 제목 해시)
    const content = `${date}_${title_jp.substring(0, 50)}`;
    const externalId = crypto.createHash('md5').update(content, 'utf-8').digest('hex');

    const newNews = await prisma.vocaNews.create({
      data: {
        external_id: externalId,
        category,
        created_at: new Date(),
        date: new Date(date),
        url,
        title_jp,
        title_kr: title_kr || "",
      },
    });

    revalidateTag("voca-news");
    revalidatePath("/news"); // 뉴스 페이지 갱신

    await recordAudit(session.user, wasRevived(newNews) ? "restore" : "create", "news", newNews.id, newNews.title_kr || newNews.title_jp, wasRevived(newNews) ? "재등록 복구" : null);
    return NextResponse.json(newNews);
  } catch (error) {
    console.error("Error creating news:", error);
    return NextResponse.json({ message: "뉴스 등록에 실패했습니다." }, { status: 500 });
  }
}

// 다중 삭제
export async function DELETE(request: NextRequest) {
  const session = await requirePermission("news");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { ids } = body;

    if (!isValidIds(ids, "int")) {
      return NextResponse.json({ message: "삭제할 항목을 선택해 주세요." }, { status: 400 });
    }

    await softDeleteResources("news", ids, session.user);

    revalidateTag("voca-news");
    revalidatePath("/news");

    return NextResponse.json({ message: "뉴스 삭제가 완료됐습니다." });
  } catch (error) {
    console.error("Error deleting news:", error);
    return NextResponse.json({ message: "뉴스 삭제에 실패했습니다." }, { status: 500 });
  }
}
