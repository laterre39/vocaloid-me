/**
 * 사이트 데이터 캐시 태그 전체 목록.
 *
 * 평소에는 기능별 라우트가 자기 태그만 무효화한다. 이 목록은 어드민
 * '전체 캐시 비우기' 비상 버튼이 한 번에 무효화할 때만 쓴다.
 * 새 unstable_cache/fetch 태그를 추가하면 여기도 함께 추가해야 한다.
 */
export const ALL_CACHE_TAGS = [
  // 콘텐츠 (DB)
  "voca-picks",
  "voca-playlists",
  "voca-albums",
  "voca-events",
  "voca-news",
  "voca-birthdays",
  "voca-promo-popups",
  "voca-communities",
  "voca-sites",
  "voca-classics",
  "voca-ranking-snapshot",
  // 외부 API 메타데이터
  "playlist-tracks",
  "voca-album-data",
  "vocadb-ranking",
  "birthday-profile-images",
  "youtube-video-meta",
  // 어드민/인증 보조
  "users",
  "whitelist",
] as const;

/** 전체 캐시 비우기 후 다시 생성할 주요 공개 경로. */
export const CACHE_CLEAR_PATHS = [
  "/",
  "/music",
  "/playlists",
  "/albums",
  "/event",
  "/gallery",
  "/news",
  "/about",
] as const;
