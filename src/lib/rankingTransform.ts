import { buildArtistLine, type ArtistInfo } from "./artistLine.ts";
import type { Pv, WebLink } from "../types/song";

/**
 * VocaDB 랭킹 응답 → 화면 곡 변환 단일 구현.
 * 예전에는 메인 랭킹 위젯과 음악 페이지가 각자 변환해 대표 PV 선택
 * 규칙이 서로 갈라져 있었다. 대표 링크 우선순위만 옵션으로 남긴다.
 * - 메인 위젯(preferSpotify=false): 유튜브 Original → 니코 Original →
 *   유튜브 → 니코 → 첫 PV (Spotify 링크는 대표로 쓰지 않는다)
 * - 음악 페이지(preferSpotify=true): 유튜브 Original → Spotify →
 *   니코 Original → 빌리빌리 Original → 첫 PV
 */

export interface RankingSourcePv {
  id?: number;
  service: string;
  url: string;
  thumbUrl?: string;
  author?: string;
  pvType: string;
  disabled: boolean;
}

export interface RankingSourceWebLink {
  description: string;
  url: string;
  disabled?: boolean;
}

export interface RankingSourceSong {
  name: string;
  artistString?: string;
  artists?: ArtistInfo[];
  pvs?: RankingSourcePv[];
  webLinks?: RankingSourceWebLink[];
  lengthSeconds?: number;
  publishDate?: string;
  rankChange?: number | null;
  isNewEntry?: boolean;
}

export interface RankingSong {
  rank: number;
  title: string;
  /** '프로듀서 feat. 보컬로이드' 형식 */
  artistLine: string;
  thumbnailUrl: string;
  platformId: string;
  mainUrl: string;
  duration: string;
  publishDate?: string;
  rankChange?: number | null;
  isNewEntry?: boolean;
  /** 플랫폼별 대표 PV (음악 페이지 플랫폼 버튼용) */
  pvs: Pv[];
  webLinks: WebLink[];
}

export function getYouTubeId(url: string): string | null {
  const regex =
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/ ]{11})/;
  const match = url.match(regex);
  return match ? match[1] : null;
}

export function formatDuration(totalSeconds?: number): string {
  if (!totalSeconds || Number.isNaN(totalSeconds) || totalSeconds <= 0) {
    return "N/A";
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function transformRankingSongs(
  items: RankingSourceSong[],
  limit: number,
  options: { preferSpotify?: boolean } = {},
): RankingSong[] {
  const transformed = items.map((item) => {
    const enabledPvs = (item.pvs ?? []).filter((pv) => !pv.disabled && pv.url);
    const enabledWebLinks = (item.webLinks ?? []).filter(
      (link) => !link.disabled && link.url,
    );

    const youtubeOriginal = enabledPvs.find(
      (pv) =>
        pv.service === "Youtube" &&
        pv.pvType === "Original" &&
        !pv.author?.includes("Topic"),
    );
    const spotifyLink = enabledWebLinks.find(
      (link) => link.description === "Spotify",
    );
    const nicoOriginal = enabledPvs.find(
      (pv) => pv.service === "NicoNicoDouga" && pv.pvType === "Original",
    );
    const bilibiliOriginal = enabledPvs.find(
      (pv) => pv.service === "Bilibili" && pv.pvType === "Original",
    );
    const youtubeAny = enabledPvs.find(
      (pv) => pv.service === "Youtube" && !pv.author?.includes("Topic"),
    );
    const nicoAny = enabledPvs.find((pv) => pv.service === "NicoNicoDouga");

    let mainUrl = "";
    let primaryPv: RankingSourcePv | undefined;
    if (options.preferSpotify) {
      primaryPv =
        youtubeOriginal ?? nicoOriginal ?? bilibiliOriginal ?? enabledPvs[0];
      mainUrl =
        youtubeOriginal?.url ??
        spotifyLink?.url ??
        nicoOriginal?.url ??
        bilibiliOriginal?.url ??
        enabledPvs[0]?.url ??
        "";
    } else {
      primaryPv =
        youtubeOriginal ?? nicoOriginal ?? youtubeAny ?? nicoAny ?? enabledPvs[0];
      mainUrl = primaryPv?.url ?? "";
    }
    if (!mainUrl) return null;

    const youtubeId =
      primaryPv?.service === "Youtube" ? getYouTubeId(primaryPv.url) : null;
    const thumbnailUrl = youtubeId
      ? `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`
      : primaryPv?.thumbUrl || "";

    // 플랫폼별 대표 링크 하나씩 (Original 우선)
    const pvByService = new Map<string, RankingSourcePv>();
    for (const pv of enabledPvs) {
      const existing = pvByService.get(pv.service);
      if (
        !existing ||
        (existing.pvType !== "Original" && pv.pvType === "Original")
      ) {
        pvByService.set(pv.service, pv);
      }
    }

    const song: Omit<RankingSong, "rank"> = {
      title: item.name || "Untitled",
      artistLine: buildArtistLine(item.artists, item.artistString),
      thumbnailUrl,
      platformId: youtubeId || "",
      mainUrl,
      duration: formatDuration(item.lengthSeconds),
      publishDate: item.publishDate,
      rankChange: item.rankChange ?? null,
      isNewEntry: item.isNewEntry ?? false,
      pvs: Array.from(pvByService.values()).map((pv) => ({
        id: pv.id ?? 0,
        service: pv.service,
        url: pv.url,
      })),
      webLinks: spotifyLink
        ? [{ description: spotifyLink.description, url: spotifyLink.url }]
        : [],
    };
    return song;
  });

  return transformed
    .filter((song): song is Omit<RankingSong, "rank"> => song !== null)
    .slice(0, limit)
    .map((song, index) => ({ ...song, rank: index + 1 }));
}
