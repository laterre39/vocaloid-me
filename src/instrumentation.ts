/**
 * 서버 기동 시 1회 실행되는 훅 (Next.js instrumentation).
 * 환경변수 검증을 여기서 수행해 설정 누락을 배포 직후 로그에서
 * 바로 확인할 수 있게 한다.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { validateEnv } = await import('@/lib/env');
  validateEnv();
}
