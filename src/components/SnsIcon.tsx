import { Link2 } from "lucide-react";
import {
  FaBluesky,
  FaDiscord,
  FaFacebook,
  FaGithub,
  FaInstagram,
  FaThreads,
  FaTiktok,
  FaTwitch,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import { SNS_LABELS, snsService, type SnsService } from "@/lib/snsLink";

const SERVICE_ICONS: Record<Exclude<SnsService, "link">, typeof FaXTwitter> = {
  x: FaXTwitter,
  youtube: FaYoutube,
  discord: FaDiscord,
  instagram: FaInstagram,
  github: FaGithub,
  facebook: FaFacebook,
  twitch: FaTwitch,
  tiktok: FaTiktok,
  threads: FaThreads,
  bluesky: FaBluesky,
};

/** SNS 주소 도메인에 맞는 아이콘. 유명 SNS가 아니면 기본 링크 아이콘. */
export function SnsIcon({ url, size = 16 }: { url: string; size?: number }) {
  const service = snsService(url);
  if (service === "link") return <Link2 size={size} aria-hidden />;
  const Icon = SERVICE_ICONS[service];
  return <Icon size={size} aria-hidden />;
}

/** SNS 링크의 서비스 이름 (aria-label·툴팁용). */
export function snsLabel(url: string) {
  return SNS_LABELS[snsService(url)];
}
