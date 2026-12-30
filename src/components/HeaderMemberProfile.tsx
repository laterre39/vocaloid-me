import { getCachedSession } from "@/lib/session";
import { HeaderProfileLink } from "./Header";

/**
 * 헤더 프로필 서버 컴포넌트.
 *
 * 예전에는 헤더(클라이언트)가 마운트 후 /api/auth/session을 조회해
 * 프로필이 한 박자 늦게 나타났다. 지금은 루트 레이아웃이 이 컴포넌트를
 * Suspense 슬롯으로 헤더에 넣어, 서버 렌더 스트림에 프로필이 함께 실려
 * 첫 화면부터 보인다.
 *
 * 캐시 영향: 루트 레이아웃은 테마 쿠키 SSR 때문에 이미 동적 렌더링이고,
 * 페이지 데이터는 unstable_cache(6시간)로 따로 캐시되므로 이 슬롯이
 * 데이터 캐시를 깨지 않는다. 세션 쿠키가 없는 비로그인 요청은
 * getServerSession이 쿠키 확인에서 끝나 DB 조회를 하지 않는다.
 * 로그인 요청도 전체 페이지 로드 때만 조회하고(소프트 내비게이션에서는
 * 레이아웃이 유지돼 재조회 없음), 프로필 수정 후에는 저장 쪽
 * router.refresh()가 레이아웃을 다시 렌더해 아바타가 갱신된다.
 * Suspense로 분리돼 있어 세션 조회가 본문 렌더를 막지도 않는다.
 */
export async function HeaderMemberProfile() {
  let session = null;
  try {
    session = await getCachedSession();
  } catch (error) {
    // DB 장애 시에도 헤더·페이지 전체가 죽지 않게 프로필만 숨긴다.
    console.error("헤더 프로필 세션 조회 실패:", error);
    return null;
  }
  if (!session?.user) return null;
  return (
    <HeaderProfileLink
      name={session.user.name ?? ""}
      image={session.user.image ?? null}
    />
  );
}

/**
 * 세션 쿠키가 있을 때만 쓰는 자리 표시자.
 * 아바타와 같은 크기(36px 원형)를 미리 잡아 스트림 도착 시
 * 헤더 레이아웃이 밀리지 않게 한다. 비로그인에게는 렌더하지 않는다.
 */
export function HeaderProfilePlaceholder() {
  return (
    <span
      aria-hidden
      className="ml-0.5 h-9 w-9 flex-none animate-pulse rounded-full bg-[var(--line)]"
    />
  );
}
