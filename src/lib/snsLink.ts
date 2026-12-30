/** SNS 링크 주소의 도메인으로 서비스를 구분한다. 유명 SNS만 전용 아이콘을 쓰고 나머지는 기본 링크로 표시한다. */

export type SnsService =
  | "x"
  | "youtube"
  | "discord"
  | "instagram"
  | "github"
  | "facebook"
  | "twitch"
  | "tiktok"
  | "threads"
  | "bluesky"
  | "link";

const SERVICE_DOMAINS: { service: Exclude<SnsService, "link">; domains: string[] }[] = [
  { service: "x", domains: ["x.com", "twitter.com"] },
  { service: "youtube", domains: ["youtube.com", "youtu.be"] },
  { service: "discord", domains: ["discord.com", "discord.gg"] },
  { service: "instagram", domains: ["instagram.com"] },
  { service: "github", domains: ["github.com"] },
  { service: "facebook", domains: ["facebook.com", "fb.com"] },
  { service: "twitch", domains: ["twitch.tv"] },
  { service: "tiktok", domains: ["tiktok.com"] },
  { service: "threads", domains: ["threads.net", "threads.com"] },
  { service: "bluesky", domains: ["bsky.app"] },
];

export const SNS_LABELS: Record<SnsService, string> = {
  x: "X",
  youtube: "유튜브",
  discord: "디스코드",
  instagram: "인스타그램",
  github: "깃허브",
  facebook: "페이스북",
  twitch: "트위치",
  tiktok: "틱톡",
  threads: "스레드",
  bluesky: "블루스카이",
  link: "SNS",
};

export function snsService(url: string): SnsService {
  const raw = url.trim();
  if (!raw) return "link";
  let hostname: string;
  try {
    hostname = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return "link";
  }
  hostname = hostname.replace(/^www\./, "");
  for (const { service, domains } of SERVICE_DOMAINS) {
    if (domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) {
      return service;
    }
  }
  return "link";
}
