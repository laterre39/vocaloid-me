'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * 사이트 헤더/푸터 표시 여부.
 * 어드민 셸을 쓰는 경우(권한이 하나라도 있는 유저)만 감추고,
 * 권한이 없어 접근 권한 화면이 뜨는 경우는 서브페이지처럼
 * 헤더·푸터 사이 컨텐츠 영역에 카드가 들어가야 하므로 그대로 보여준다.
 * hasAdminAccess는 서버 세션으로 판정해 첫 렌더부터 맞춘다.
 */
export function SiteChrome({
  children,
  hasAdminAccess = false,
}: {
  children: ReactNode;
  hasAdminAccess?: boolean;
}) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin') && hasAdminAccess) return null;
  return <>{children}</>;
}
