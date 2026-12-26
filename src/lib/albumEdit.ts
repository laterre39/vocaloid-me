import type { AlbumEditData } from "@/services/albumService";
import {
  isHttpsUrl,
  isOptionalBoundedString,
  TEXT_LIMITS,
} from "@/lib/validation";

/**
 * 어드민 앨범 수정본 입력 파싱.
 * 본문에 수정본 키가 하나도 없으면 null을 돌려 기존 값을 건드리지 않는다
 * (추천 노출 토글처럼 일부만 보내는 호출이 수정본을 지우지 않게).
 * 형식이 잘못되면 "invalid"를 돌린다.
 */
export function parseAlbumEditBody(
  body: Record<string, unknown>,
): AlbumEditData | null | "invalid" {
  const keys = [
    "title",
    "artist",
    "releaseYear",
    "releaseDate",
    "coverUrl",
    "tracks",
    "purchaseLinks",
  ] as const;
  if (!keys.some((key) => key in body)) return null;

  if (
    !isOptionalBoundedString(body.title, TEXT_LIMITS.title) ||
    !isOptionalBoundedString(body.artist, TEXT_LIMITS.creator)
  ) {
    return "invalid";
  }
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : null;
  const artist =
    typeof body.artist === "string" && body.artist.trim()
      ? body.artist.trim()
      : null;

  let releaseYear: number | null = null;
  if (body.releaseYear !== undefined && body.releaseYear !== null && body.releaseYear !== "") {
    const year = Number(body.releaseYear);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      return "invalid";
    }
    releaseYear = year;
  }

  let releaseDate: Date | null = null;
  if (body.releaseDate !== undefined && body.releaseDate !== null && body.releaseDate !== "") {
    if (
      typeof body.releaseDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.releaseDate)
    ) {
      return "invalid";
    }
    const date = new Date(`${body.releaseDate}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== body.releaseDate
    ) {
      return "invalid";
    }
    releaseDate = date;
    // 발매일이 있으면 연도는 그 값으로 맞춘다.
    releaseYear = date.getUTCFullYear();
  }

  let coverUrl: string | null = null;
  if (body.coverUrl !== undefined && body.coverUrl !== null && body.coverUrl !== "") {
    if (!isHttpsUrl(body.coverUrl)) return "invalid";
    coverUrl = body.coverUrl.trim();
  }

  let tracks: AlbumEditData["tracks"] = null;
  if (body.tracks !== undefined && body.tracks !== null) {
    if (!Array.isArray(body.tracks) || body.tracks.length > 50) {
      return "invalid";
    }
    tracks = [];
    for (const item of body.tracks) {
      if (!item || typeof item !== "object") return "invalid";
      const track = item as Record<string, unknown>;
      if (
        typeof track.name !== "string" ||
        !track.name.trim() ||
        track.name.length > TEXT_LIMITS.title ||
        !isOptionalBoundedString(track.artistString, TEXT_LIMITS.creator)
      ) {
        return "invalid";
      }
      const length = track.lengthSeconds;
      if (
        length !== undefined &&
        length !== null &&
        (!Number.isInteger(length) || (length as number) < 0 || (length as number) > 86_400)
      ) {
        return "invalid";
      }
      tracks.push({
        name: track.name.trim(),
        artistString:
          typeof track.artistString === "string"
            ? track.artistString.trim()
            : "",
        lengthSeconds: typeof length === "number" ? length : null,
      });
    }
  }

  let purchaseLinks: AlbumEditData["purchase_links"] = null;
  if (body.purchaseLinks !== undefined && body.purchaseLinks !== null) {
    if (!Array.isArray(body.purchaseLinks) || body.purchaseLinks.length > 10) {
      return "invalid";
    }
    purchaseLinks = [];
    for (const item of body.purchaseLinks) {
      if (!item || typeof item !== "object") return "invalid";
      const link = item as Record<string, unknown>;
      if (
        typeof link.description !== "string" ||
        !link.description.trim() ||
        link.description.length > TEXT_LIMITS.buttonLabel ||
        !isHttpsUrl(link.url)
      ) {
        return "invalid";
      }
      purchaseLinks.push({
        description: link.description.trim(),
        url: (link.url as string).trim(),
      });
    }
  }

  return {
    title,
    artist,
    release_year: releaseYear,
    release_date: releaseDate,
    cover_url: coverUrl,
    tracks,
    purchase_links: purchaseLinks,
  };
}

/** 수정본에 실제 값이 하나라도 있는지 (마이그레이션 전 저장 가능 여부 판단). */
export function hasAlbumEditValues(edit: AlbumEditData): boolean {
  return Object.values(edit).some(
    (value) =>
      value !== null &&
      value !== undefined &&
      (!Array.isArray(value) || value.length > 0),
  );
}
