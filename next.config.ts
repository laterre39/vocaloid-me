/** @type {import('next').NextConfig} */

const isProduction = process.env.NODE_ENV === 'production';
// Vercel 프리뷰 툴바(vercel.live)는 프로덕션이 아닌 환경에서만 허용한다.
const isVercelProduction = process.env.VERCEL_ENV === 'production';

/**
 * Content-Security-Policy.
 * - Next.js 인라인 스크립트(테마 초기화·hydration)와 인라인 스타일 때문에
 *   script/style에 'unsafe-inline'이 필요하다 (nonce 방식은 전 페이지
 *   동적 렌더링을 강제해 도입하지 않음). 그래도 외부 스크립트 주입,
 *   object, base 태그 하이재킹은 차단된다.
 * - img-src는 홍보 팝업의 임의 https 이미지와 니코니코 썸네일(호스트가
 *   일정하지 않음) 때문에 https: 전체를 허용한다.
 * - frame-src는 유튜브 임베드(react-youtube)만 허용하고, script-src의
 *   youtube.com·s.ytimg.com은 react-youtube가 삽입하는 iframe_api 스크립트용이다.
 * - connect-src의 youtube.com은 추천곡 oEmbed 클라이언트 조회용,
 *   vercel 도메인은 Analytics용이다.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  [
    "script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com https://va.vercel-scripts.com",
    isProduction ? '' : "'unsafe-eval'",
    isVercelProduction ? '' : 'https://vercel.live',
  ]
    .filter(Boolean)
    .join(' '),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  [
    "connect-src 'self' https://www.youtube.com https://va.vercel-scripts.com https://vitals.vercel-insights.com",
    isVercelProduction ? '' : 'https://vercel.live wss://vercel.live',
  ]
    .filter(Boolean)
    .join(' '),
  [
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
    isVercelProduction ? '' : 'https://vercel.live',
  ]
    .filter(Boolean)
    .join(' '),
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com https://nid.naver.com",
  "frame-ancestors 'self'",
  isProduction ? 'upgrade-insecure-requests' : '',
]
  .filter(Boolean)
  .join('; ');

const nextConfig = {
  // X-Powered-By: Next.js 헤더를 노출하지 않는다.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          // OAuth 팝업 흐름을 깨지 않으면서 교차 출처 창 접근을 제한한다.
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
          // HSTS는 https 프로덕션에서만 의미가 있다. includeSubDomains·preload는
          // 서브도메인 전체가 https로 고정되는 결정이라 넣지 않는다.
          ...(isProduction
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=31536000',
                },
              ]
            : []),
        ],
      },
    ];
  },
  images: {
    // 외부 썸네일은 각 컴포넌트에서 unoptimized로 우회하고, 로컬 이미지만
    // 최적화한다. 변환 종류와 재변환을 줄여 Vercel 한도를 아낀다.
    minimumCacheTTL: 2678400, // 31일
    deviceSizes: [640, 828, 1080, 1920],
    imageSizes: [256, 384],
    qualities: [75],
    remotePatterns: [
      // 유튜브 섬네일
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        port: '',
        pathname: '/vi/**',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
        port: '',
        pathname: '/vi/**',
      },

      // 스포티파이 섬네일
      {
        protocol: 'https',
        hostname: 'i.scdn.co',
        port: '',
        pathname: '/image/**',
      },

      // VocaDB 앨범 커버
      {
        protocol: 'https',
        hostname: 'static.vocadb.net',
        port: '',
        pathname: '/img/**',
      },

      // 구글 계정
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/a/**',
      },

      // 네이버 계정
      {
        protocol: 'https',
        hostname: 'phinf.pstatic.net',
        port: '',
        pathname: '/contact/**',
      },
    ],
  },
};

export default nextConfig;
