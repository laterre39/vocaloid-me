import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCachedSession } from "@/lib/session";
import {
  findAlbumRows,
  getAlbumDelegate,
  getVocaAlbums,
} from "@/services/albumService";
import AlbumManagementClient, {
  type AlbumRow,
} from "@/components/AlbumManagementClient";
import AccessDenied from "@/components/AccessDenied";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "앨범 관리",
};

// 순서 조정 화면의 앨범명·커버를 VocaDB에서 가져오므로 서울 리전 고정 (앨범 페이지와 동일).
export const preferredRegion = "icn1";

export default async function AlbumManagementPage() {
  const session = await getCachedSession();

  if (!hasPermission(session?.user, "albums")) {
    if (!session) {
      redirect("/auth/signin?callbackUrl=/admin/albums");
    }
    return <AccessDenied />;
  }

  // 마이그레이션 미적용 환경에서는 빈 목록으로 표시한다.
  let albums: AlbumRow[] = [];
  const delegate = getAlbumDelegate();
  if (delegate) {
    try {
      albums = (await findAlbumRows(delegate)).map((row) => ({
        ...row,
        release_date: row.release_date
          ? new Date(row.release_date).toISOString().slice(0, 10)
          : null,
        tracks: Array.isArray(row.tracks)
          ? (row.tracks as AlbumRow["tracks"])
          : null,
        purchase_links: Array.isArray(row.purchase_links)
          ? (row.purchase_links as AlbumRow["purchase_links"])
          : null,
      }));
    } catch (error) {
      console.error("앨범 목록 조회 실패:", error);
    }
  }

  // 순서 조정 화면에 앨범명·커버를 보여주기 위해 메타데이터를 합친다.
  // VocaDB 조회에 실패한 앨범은 이름 없이 ID로 표시된다.
  if (albums.length > 0) {
    const metaById = new Map(
      (await getVocaAlbums()).map((album) => [album.id, album]),
    );
    albums = albums.map((album) => {
      const meta = metaById.get(album.id);
      return meta
        ? {
            ...album,
            name: meta.name,
            artistString: meta.artistString,
            coverUrl: meta.coverUrl,
          }
        : album;
    });
  }

  return <AlbumManagementClient initialAlbums={albums} />;
}
