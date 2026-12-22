import type { ReactNode } from 'react';

/**
 * 사이트 헤더/푸터 래퍼.
 * 어드민 셸을 쓰는 경우(권한이 하나라도 있는 유저)만 감추는데, 판정은
 * 루트 레이아웃이 아니라 어드민 레이아웃이 한다. 어드민 레이아웃이
 * 권한 확인 후 `[data-site-chrome]{display:none}` 스타일을 렌더하므로
 * 공개 페이지는 세션 조회 없이 이 래퍼를 그대로 보여준다.
 * 권한이 없어 접근 권한 화면이 뜨는 경우는 스타일이 없어
 * 헤더·푸터 사이 컨텐츠 영역에 카드가 들어간다 (기존 동작 유지).
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  // display:contents라 헤더 sticky 등 기존 레이아웃에 영향을 주지 않는다.
  return (
    <div data-site-chrome className="contents">
      {children}
    </div>
  );
}

/**
 * 본문 바로가기 링크. 평소에는 숨겨져 있고 키보드 포커스를 받을 때만 보인다.
 * 어드민 셸에서는 사이트 크롬과 함께 감춰지고, 어드민 레이아웃이
 * 어드민 본문(#admin-main-content)으로 가는 링크를 따로 렌더한다.
 */
export function SkipLink() {
  return (
    <a
      data-site-chrome-skip
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-miku-400 focus:px-5 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-miku-ink"
    >
      본문 바로가기
    </a>
  );
}
