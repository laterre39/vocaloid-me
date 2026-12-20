import { NextResponse, type NextRequest } from "next/server";

/**
 * 어드민 진입 가드.
 * 세션 쿠키가 아예 없으면 페이지·스켈레톤이 뜨기 전에
 * 로그인 페이지로 바로 보낸다(callbackUrl에 원래 경로 유지).
 * DB 세션 방식이라 쿠키 유효성 검증은 각 페이지의 기존
 * getServerSession 체크가 그대로 담당한다.
 */
export function middleware(request: NextRequest) {
  const hasSessionCookie =
    request.cookies.has("next-auth.session-token") ||
    request.cookies.has("__Secure-next-auth.session-token");

  if (!hasSessionCookie) {
    const signInUrl = new URL("/auth/signin", request.url);
    signInUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
    return NextResponse.redirect(signInUrl);
  }

  // 레이아웃이 현재 어드민 경로를 알아 권한 판정을
  // 페이지·스켈레톤보다 먼저 끝낼 수 있게 헤더로 넘긴다.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-admin-pathname", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
