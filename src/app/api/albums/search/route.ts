import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/adminAuth";
import { fetchWithRetry } from "@/lib/fetchWithRetry";

// VocaDB Cloudflare 403 방지: 서울 리전 고정 (랭킹 API와 동일).
export const preferredRegion = 'icn1';

/**
 * 어드민 앨범 검색 프록시.
 * /api/albums/names는 이름 문자열만 반환해 ID를 알 수 없으므로,
 * ID·커버까지 주는 /api/albums?query= 검색을 사용한다.
 */
export async function GET(request: NextRequest) {
  const session = await requirePermission("albums");
  if (!session) {
    return NextResponse.json({ message: "권한이 없습니다." }, { status: 403 });
  }

  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json([]);
  if (q.length > 100) {
    return NextResponse.json(
      { message: "검색어가 너무 깁니다." },
      { status: 400 },
    );
  }

  try {
    const url =
      `https://vocadb.net/api/albums?query=${encodeURIComponent(q)}` +
      `&maxResults=15&fields=MainPicture&nameMatchMode=Auto&preferAccurateMatches=true&lang=Default`;
    const headers = {
      Accept: "application/json",
      "User-Agent": "vocaloid.me/1.0 (+https://vocaloid.me)",
    };
    const res = await fetchWithRetry(url, (attempt) => ({
      headers,
      ...(attempt === 0 ? {} : { cache: "no-store" as const }),
      signal: AbortSignal.timeout(8000),
    }));
    if (!res.ok) {
      return NextResponse.json(
        { message: "VocaDB 검색에 실패했습니다." },
        { status: 502 },
      );
    }
    const data: unknown = await res.json();
    if (
      !data ||
      typeof data !== "object" ||
      !Array.isArray((data as { items?: unknown }).items)
    ) {
      return NextResponse.json(
        { message: "VocaDB 검색에 실패했습니다." },
        { status: 502 },
      );
    }
    const albums = (data as { items: unknown[] }).items.filter(
      (
        album,
      ): album is {
        id: number;
        name: string;
        artistString?: string;
        discType?: string;
        releaseDate?: { year?: number; isEmpty?: boolean } | null;
        mainPicture?: { urlThumb?: string } | null;
      } =>
        typeof album === "object" &&
        album !== null &&
        typeof (album as { id?: unknown }).id === "number" &&
        typeof (album as { name?: unknown }).name === "string",
    );
    return NextResponse.json(
      albums.map((album) => ({
        vocadbId: album.id,
        name: album.name,
        artistString: album.artistString ?? "",
        discType: album.discType ?? "Album",
        releaseYear:
          album.releaseDate && !album.releaseDate.isEmpty
            ? (album.releaseDate.year ?? null)
            : null,
        coverUrl: album.mainPicture?.urlThumb ?? null,
      })),
    );
  } catch (error) {
    console.error("VocaDB 앨범 검색 실패:", error);
    return NextResponse.json({ message: "VocaDB 검색에 실패했습니다." }, { status: 502 });
  }
}
