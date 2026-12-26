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
 * 형식이 잘못되면 { error }로 어느 입력이 문제인지 돌린다.
 */
export function parseAlbumEditBody(
  body: Record<string, unknown>,
): AlbumEditData | null | { error: string } {
  const keys = [
    "title",
    "artist",
    "releaseYear",
    "releaseDate",
    "coverUrl",
    "tracks",
    "purchaseLinks",
    "discType",
    "genres",
    "vocalists",
    "producers",
  ] as const;
  if (!keys.some((key) => key in body)) return null;

  if (!isOptionalBoundedString(body.title, TEXT_LIMITS.title)) {
    return { error: `앨범 제목은 ${TEXT_LIMITS.title}자 이내로 입력해 주세요.` };
  }
  if (!isOptionalBoundedString(body.artist, TEXT_LIMITS.creator)) {
    return { error: `아티스트는 ${TEXT_LIMITS.creator}자 이내로 입력해 주세요.` };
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
      return { error: "발매 연도는 1900~2100 사이의 연도로 입력해 주세요." };
    }
    releaseYear = year;
  }

  let releaseDate: Date | null = null;
  if (body.releaseDate !== undefined && body.releaseDate !== null && body.releaseDate !== "") {
    if (
      typeof body.releaseDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.releaseDate)
    ) {
      return { error: "발매일 형식이 올바르지 않습니다." };
    }
    const date = new Date(`${body.releaseDate}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== body.releaseDate
    ) {
      return { error: "발매일 형식이 올바르지 않습니다." };
    }
    releaseDate = date;
    // 발매일이 있으면 연도는 그 값으로 맞춘다.
    releaseYear = date.getUTCFullYear();
  }

  let coverUrl: string | null = null;
  if (body.coverUrl !== undefined && body.coverUrl !== null && body.coverUrl !== "") {
    if (!isHttpsUrl(body.coverUrl)) {
      return { error: "표지 이미지 URL은 https 주소여야 합니다." };
    }
    coverUrl = body.coverUrl.trim();
  }

  let tracks: AlbumEditData["tracks"] = null;
  if (body.tracks !== undefined && body.tracks !== null) {
    if (!Array.isArray(body.tracks) || body.tracks.length > 50) {
      return { error: "추천 트랙은 최대 50곡까지 선택할 수 있습니다." };
    }
    tracks = [];
    for (const [index, item] of body.tracks.entries()) {
      if (!item || typeof item !== "object") {
        return { error: `추천 트랙 ${index + 1}번 입력이 올바르지 않습니다.` };
      }
      const track = item as Record<string, unknown>;
      if (typeof track.name !== "string" || !track.name.trim()) {
        return { error: `추천 트랙 ${index + 1}번 제목을 입력해 주세요.` };
      }
      if (track.name.length > TEXT_LIMITS.title) {
        return {
          error: `추천 트랙 ${index + 1}번 제목은 ${TEXT_LIMITS.title}자 이내로 입력해 주세요.`,
        };
      }
      // VocaDB 아티스트 표기는 길 수 있어 상한에서 자른다(저장 실패 방지).
      const artistString =
        typeof track.artistString === "string"
          ? track.artistString.trim().slice(0, TEXT_LIMITS.creator)
          : "";
      const length = track.lengthSeconds;
      let lengthSeconds: number | null = null;
      if (length !== undefined && length !== null && length !== "") {
        const seconds =
          typeof length === "number" ? length : Number(length);
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86_400) {
          return {
            error: `추천 트랙 ${index + 1}번 길이는 3:24 같은 형식으로 입력해 주세요.`,
          };
        }
        lengthSeconds = Math.round(seconds);
      }
      tracks.push({ name: track.name.trim(), artistString, lengthSeconds });
    }
  }

  let purchaseLinks: AlbumEditData["purchase_links"] = null;
  if (body.purchaseLinks !== undefined && body.purchaseLinks !== null) {
    if (!Array.isArray(body.purchaseLinks) || body.purchaseLinks.length > 10) {
      return { error: "구매·스트리밍 링크는 최대 10개까지 선택할 수 있습니다." };
    }
    purchaseLinks = [];
    for (const [index, item] of body.purchaseLinks.entries()) {
      if (!item || typeof item !== "object") {
        return { error: `구매·스트리밍 링크 ${index + 1}번 입력이 올바르지 않습니다.` };
      }
      const link = item as Record<string, unknown>;
      if (typeof link.description !== "string" || !link.description.trim()) {
        return { error: `구매·스트리밍 링크 ${index + 1}번 이름을 입력해 주세요.` };
      }
      // VocaDB 링크 이름이 길 수 있어 상한에서 자른다(저장 실패 방지).
      const description = link.description
        .trim()
        .slice(0, TEXT_LIMITS.buttonLabel);
      // VocaDB 링크에는 http 주소도 섞여 있어 http/https 모두 받는다.
      const url = typeof link.url === "string" ? link.url.trim() : "";
      let protocol = "";
      try {
        protocol = new URL(url).protocol;
      } catch {
        protocol = "";
      }
      if (
        (protocol !== "https:" && protocol !== "http:") ||
        url.length > TEXT_LIMITS.url
      ) {
        return {
          error: `구매·스트리밍 링크 ${index + 1}번 URL이 올바르지 않습니다.`,
        };
      }
      purchaseLinks.push({ description, url });
    }
  }

  const metaText = (
    value: unknown,
    label: string,
  ): string | null | { error: string } => {
    if (!isOptionalBoundedString(value, TEXT_LIMITS.description)) {
      return { error: `${label}은(는) ${TEXT_LIMITS.description}자 이내로 입력해 주세요.` };
    }
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };
  const discType = metaText(body.discType, "앨범 종류");
  if (discType && typeof discType === "object") return discType;
  const genres = metaText(body.genres, "장르");
  if (genres && typeof genres === "object") return genres;
  const vocalists = metaText(body.vocalists, "사용 보컬로이드");
  if (vocalists && typeof vocalists === "object") return vocalists;
  const producers = metaText(body.producers, "참여 프로듀서");
  if (producers && typeof producers === "object") return producers;

  return {
    title,
    artist,
    release_year: releaseYear,
    release_date: releaseDate,
    cover_url: coverUrl,
    tracks,
    purchase_links: purchaseLinks,
    disc_type: discType,
    genres,
    vocalists,
    producers,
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
