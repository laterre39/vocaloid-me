/**
 * 환경변수 시작 검증 (instrumentation에서 서버 기동 시 1회 실행).
 *
 * - 프로덕션 런타임(VERCEL_ENV=production, 또는 Vercel이 아닌
 *   NODE_ENV=production)에서 핵심 변수(DATABASE_URL, NEXTAUTH_SECRET,
 *   OAuth 클라이언트)가 없으면 기동을 실패시켜, 로그인·DB가 조용히
 *   깨진 채로 배포되는 것을 막는다. Vercel 프리뷰는 NODE_ENV가
 *   production이어도 경고만 남긴다 (프리뷰 전용 변수 구성을 막지 않음).
 * - 선택 변수(YouTube 키, cron/revalidate 시크릿 등)는 없으면 경고만
 *   남긴다. 해당 기능만 비활성화되고 사이트 본체는 동작하기 때문이다.
 * - 빌드 단계와 개발 환경에서는 경고만 남긴다 (로컬에서 일부 변수 없이
 *   화면만 확인하는 흐름을 막지 않기 위함).
 * 값 자체는 로그에 남기지 않고 변수 이름만 알린다.
 */

const REQUIRED_IN_PRODUCTION = [
  'DATABASE_URL',
  'NEXTAUTH_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'NAVER_CLIENT_ID',
  'NAVER_CLIENT_SECRET',
] as const;

const OPTIONAL = [
  'NEXTAUTH_URL',
  'YOUTUBE_API_KEY',
  'CRON_SECRET',
  'REVALIDATE_SECRET',
] as const;

function isMissing(name: string): boolean {
  const value = process.env[name];
  return value === undefined || value.trim() === '';
}

export function validateEnv(): void {
  // 빌드 중에는 런타임 변수가 없을 수 있어 검증하지 않는다.
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const missingRequired = REQUIRED_IN_PRODUCTION.filter(isMissing);
  const missingOptional = OPTIONAL.filter(isMissing);

  const formatProblems: string[] = [];
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl && !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    formatProblems.push('DATABASE_URL');
  }
  const nextAuthUrl = process.env.NEXTAUTH_URL;
  if (nextAuthUrl && !/^https?:\/\//.test(nextAuthUrl)) {
    formatProblems.push('NEXTAUTH_URL');
  }

  if (missingOptional.length > 0) {
    console.warn(
      `[env] 선택 환경변수가 없어 관련 기능이 비활성화됩니다: ${missingOptional.join(', ')}`,
    );
  }
  if (formatProblems.length > 0) {
    console.warn(
      `[env] 환경변수 형식이 올바르지 않은 것 같습니다: ${formatProblems.join(', ')}`,
    );
  }

  if (missingRequired.length === 0) return;

  const message = `[env] 필수 환경변수가 없습니다: ${missingRequired.join(', ')}`;
  const vercelEnv = process.env.VERCEL_ENV;
  const isProductionRuntime = vercelEnv
    ? vercelEnv === 'production'
    : process.env.NODE_ENV === 'production';
  if (isProductionRuntime) {
    throw new Error(message);
  }
  console.warn(`${message} (프로덕션이 아니라 계속 진행합니다)`);
}
