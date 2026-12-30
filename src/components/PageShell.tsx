'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * 공개 서브페이지만 사이트 컨테이너로 감싼다.
 * 홈(섹션 밴드 전체 너비), 인증·에러·404(AuthShell 자체 컨테이너),
 * 어드민(AdminShell/최소 프레임)은 각자 프레임을 가져 여기서 감싸면
 * 컨테이너가 이중으로 중첩되므로 그대로 렌더링한다.
 * 새 공개 페이지를 추가하면 아래 목록에 경로를 넣어야 한다.
 */
const CONTAINER_ROUTES = [
  '/about',
  '/albums',
  '/event',
  '/gallery',
  '/music',
  '/mypage',
  '/news',
  '/playlists',
];

export function PageShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  const inContainer = CONTAINER_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  if (!inContainer) {
    return <>{children}</>;
  }

  return <div className="site-container py-10 sm:py-14">{children}</div>;
}
