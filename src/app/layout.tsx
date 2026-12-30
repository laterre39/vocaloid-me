import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import "./globals.css";
import { Header } from "@/components/Header";
import {
  HeaderMemberProfile,
  HeaderProfilePlaceholder,
} from "@/components/HeaderMemberProfile";
import { Footer } from "@/components/Footer";
import localFont from 'next/font/local'
import { ScrollToTopButton } from '@/components/ScrollToTopButton';
import { getVocaBirthdays } from "@/services/birthdayService";
import { getVocaSites } from "@/services/siteService";
import { getActivePromoPopups } from "@/services/promoPopupService";
import dynamic from "next/dynamic";

// 홍보 팝업은 표시 조건을 만족할 때만 필요하므로 초기 번들에서 분리한다.
const PromoPopup = dynamic(
  () => import("@/components/PromoPopup").then((m) => m.PromoPopup),
);
import { MotionProvider } from "@/components/motion";
import { PageShell } from "@/components/PageShell";
import { SiteChrome, SkipLink } from "@/components/SiteChrome";
import { withFallback } from "@/lib/safeData";
import { Analytics } from "@vercel/analytics/next";
import { OG_IMAGE, SITE_NAME, SITE_TITLE_NAME, SITE_URL } from "@/lib/seo";

// 테마 쿠키. 서버가 읽어 html에 dark 클래스와 배경색을 SSR로 렌더하므로
// hydration이 클래스를 지웠다 복구하는 사이의 라이트 번쩍임이 없다.
// ThemeToggle이 토글할 때 localStorage와 함께 같은 이름으로 저장한다.
const THEME_COOKIE_NAME = 'vocaloid-theme';

// 쿠키가 없을 때(첫 방문·기존 localStorage만 있는 경우) 렌더 전에
// 저장된 테마(localStorage) 또는 시스템 설정을 적용하고, 쿠키에도 기록해
// 다음 접속부터는 서버 렌더가 맞도록 한다.
const themeInitScript = `(function(){try{var t=localStorage.getItem('vocaloid-theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';document.documentElement.style.backgroundColor=d?'#0f0f0f':'#ffffff';if(t==='dark'||t==='light'){document.cookie='vocaloid-theme='+t+'; path=/; max-age=31536000; samesite=lax';}}catch(e){}})();`;

// CSS 파일 로드 전에도 html 배경이 테마색으로 고정되게 하는 critical style.
// body 배경(globals.css의 --bg)이 html 인라인 배경을 덮어 번쩍이지 않도록
// body는 투명하게 두고 html 배경이 비치게 한다 (값은 --bg와 동일).
const themeCriticalStyle = `html{background-color:#ffffff}html.dark{background-color:#0f0f0f}html body{background-color:transparent}`;

const siteConfig = {
  title: SITE_NAME,
  description:
    "하츠네 미쿠와 보컬로이드 팬들을 위한 비공식 팬 사이트입니다. 오늘의 추천곡, 신곡·시즌 랭킹, 추천 앨범과 플레이리스트, 이벤트 일정을 확인하세요.",
  url: SITE_URL,
  keywords: [
    "보컬로이드",
    "하츠네 미쿠",
    "보컬로이드 추천곡",
    "보컬로이드 랭킹",
    "신곡 랭킹",
    "시즌 랭킹",
    "보카로 플리",
    "Vocaloid",
    "Hatsune Miku",
  ],
  author: "39AREA",
};

// 검색엔진 구조화 데이터. 실제 사이트·운영 정보만 담는다 (사이트 내 검색 기능이 없어 SearchAction은 넣지 않는다).
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      description: siteConfig.description,
      inLanguage: "ko-KR",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: siteConfig.author,
      url: SITE_URL,
      logo: `${SITE_URL}/icon.svg`,
      email: "contact@vocaloid.me",
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: SITE_TITLE_NAME,
    template: `%s | ${SITE_TITLE_NAME}`,
  },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  authors: [{ name: siteConfig.author, url: siteConfig.url }],
  creator: siteConfig.author,
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },

  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon", sizes: "180x180", type: "image/png" }],
  },

  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: siteConfig.url,
    title: siteConfig.title,
    description: siteConfig.description,
    siteName: SITE_TITLE_NAME,
    images: [OG_IMAGE],
  },

  twitter: {
    card: "summary_large_image",
    title: siteConfig.title,
    description: siteConfig.description,
    images: [OG_IMAGE.url],
    creator: `@${siteConfig.author}`,
  },
};

const pretendard = localFont({
  src: '../assets/fonts/PretendardVariable.woff2',
  display: 'swap',
  weight: '45 920',
  variable: '--font-pretendard',
})

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // 푸터에 필요한 데이터 조회 (병렬 처리).
  // DB 장애 시에도 레이아웃 전체가 죽지 않도록 조회별로 실패를 격리해
  // 해당 영역만 빈 데이터로 렌더한다 (정적 페이지까지 에러로 떨어지는 것 방지).
  // 어드민 셸 표시 여부 같은 세션 판정은 루트 레이아웃에서 하지 않는다
  // (감사 10). 어드민 레이아웃이 권한이 있을 때만 사이트 크롬을 CSS로
  // 감추는 스타일을 렌더하고, AuthProvider도 로그인 페이지에 있다.
  // 예외는 헤더 프로필 슬롯 하나뿐이다. 클라이언트에서 세션을 조회하면
  // 프로필이 늦게 나타나, 서버 컴포넌트(HeaderMemberProfile)를 Suspense로
  // 분리해 스트림에 실었다. 비로그인 요청은 쿠키 확인에서 끝나 DB 조회가
  // 없고, 본문 렌더도 세션 조회를 기다리지 않는다.
  // 단, 테마 쿠키 SSR(다크 번쩍임 방지) 때문에 cookies()를 읽으므로
  // 페이지 자체는 여전히 동적 렌더링이다. 데이터는 unstable_cache로
  // 6시간 캐시되지만 HTML의 CDN 캐시는 테마 SSR을 포기해야 가능해
  // 기존 동작 유지를 우선했다.
  const [birthdays, sites, promoPopups, cookieStore] = await Promise.all([
    withFallback("생일 목록", getVocaBirthdays(), []),
    withFallback("사이트 목록", getVocaSites(), []),
    withFallback("홍보 팝업", getActivePromoPopups(), []),
    cookies(),
  ]);
  // 쿠키에 저장된 테마가 있으면 서버 렌더부터 dark 클래스와 배경색을 맞춰
  // hydration 불일치로 인한 라이트 번쩍임을 없앤다. 쿠키가 없으면
  // 인라인 스크립트가 localStorage/시스템 설정으로 적용한다.
  const themeCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const ssrDark = themeCookie === 'dark';
  const ssrThemeKnown = themeCookie === 'dark' || themeCookie === 'light';
  // 세션 쿠키가 있을 때만 프로필 자리 표시자를 잡아 레이아웃 밀림을 막는다.
  // (next-auth 기본 쿠키명, https에서는 __Secure- 접두사가 붙는다)
  const hasSessionCookie = Boolean(
    cookieStore.get('next-auth.session-token')?.value ||
      cookieStore.get('__Secure-next-auth.session-token')?.value,
  );

  return (
    <html
      lang="ko"
      className={`${pretendard.variable} scroll-smooth${ssrDark ? ' dark' : ''}`}
      style={
        ssrThemeKnown
          ? {
              colorScheme: ssrDark ? 'dark' : 'light',
              backgroundColor: ssrDark ? '#0f0f0f' : '#ffffff',
            }
          : undefined
      }
      suppressHydrationWarning
    >
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCriticalStyle }} />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body>
        <MotionProvider>
          {/* min-h-dvh: 100vh(min-h-screen)는 아이패드 사파리에서 툴바 영역까지 포함해
              실제 보이는 높이보다 커서, 어드민 셸(min-h-dvh) 아래에 흰 영역이 남았다. */}
          <div className="relative flex min-h-dvh flex-col">
            <SkipLink />
            <SiteChrome>
              <Header
                profileSlot={
                  <Suspense
                    fallback={
                      hasSessionCookie ? <HeaderProfilePlaceholder /> : null
                    }
                  >
                    <HeaderMemberProfile />
                  </Suspense>
                }
              />
            </SiteChrome>
            <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
              <PageShell>{children}</PageShell>
            </main>
            <SiteChrome><Footer birthdays={birthdays} sites={sites} /></SiteChrome>
            <SiteChrome><ScrollToTopButton /></SiteChrome>
            <PromoPopup popups={promoPopups} />
            <Analytics />
          </div>
        </MotionProvider>
      </body>
    </html>
  );
}
