/** 복구 관리·감사 로그 화면이 공유하는 종류 라벨과 일시 표기. */

export const RESOURCE_LABELS: Record<string, string> = {
  users: "유저",
  whitelist: "화이트리스트",
  picks: "추천곡",
  classics: "시즌 랭킹",
  playlists: "플레이리스트",
  albums: "앨범",
  events: "이벤트",
  news: "뉴스",
  birthdays: "생일",
  promoPopups: "홍보 팝업",
  communities: "커뮤니티",
  sites: "사이트",
  cache: "캐시",
};

export function formatAdminDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
