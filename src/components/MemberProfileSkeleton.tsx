/**
 * 회원 정보 로딩 스켈레톤.
 *
 * 실제 화면(MemberProfileClient)과 같은 형태를 유지한다:
 * 커버 밴드 + 겹친 아바타 + 이름·역할 배지 카드, 프로필 수정 폼 카드,
 * 사이트 진입 시에만 로그아웃 행. 본문은 메인·어드민 모두 중앙 정렬.
 * 공개·어드민 스켈레톤과 같은 animate-pulse + 테마 토큰을 쓴다.
 */

function Bar({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded bg-[var(--line-soft)] ${className}`}
      aria-hidden
    />
  );
}

function FieldSkeleton({
  inputClassName = "h-10",
}: {
  inputClassName?: string;
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Bar className="h-5 w-16" />
      <Bar className={`w-full rounded-[10px] ${inputClassName}`} />
    </div>
  );
}

export function MemberProfileSkeleton({
  variant,
}: {
  variant: "site" | "admin";
}) {
  return (
    <div role="status" aria-label="회원 정보를 불러오는 중">
      {variant === "admin" ? (
        /* AdminPageHead 형태 */
        <div className="mb-[18px]">
          <div className="flex items-center gap-2.5">
            <span
              className="h-[9px] w-[9px] flex-none rounded-full bg-miku-400"
              aria-hidden
            />
            <Bar className="h-[27px] w-32" />
          </div>
          <Bar className="ml-[19px] mt-[9px] h-4 w-64 max-w-[70vw]" />
        </div>
      ) : (
        /* PageHeader 형태: 아웃라인 워드마크 + 민트 도트 제목 + 설명 */
        <div className="mb-8 sm:mb-10">
          <Bar className="h-12 w-56 max-w-[70vw] rounded-lg sm:h-16 sm:w-72" />
          <div className="mt-3 flex items-center gap-2">
            <span
              className="h-3 w-3 flex-none rounded-full bg-miku-400"
              aria-hidden
            />
            <Bar className="h-8 w-36 sm:h-9" />
          </div>
          <Bar className="mt-3 h-4 w-72 max-w-[80vw]" />
        </div>
      )}

      <div className="mx-auto w-full max-w-2xl">
        {/* 프로필 카드: 커버 밴드 + 아바타 겹침 */}
        <section className="overflow-hidden rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)]">
          <div
            aria-hidden
            className="relative h-[72px] animate-pulse"
            style={{
              background: "linear-gradient(135deg, #39c5bb, #f4a7c3)",
            }}
          >
            <span className="absolute right-4 top-3 text-sm font-extrabold tracking-[0.2em] text-white/70">
              39
            </span>
          </div>
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div
              className="relative -mt-[42px] h-[84px] w-[84px] animate-pulse rounded-full bg-[var(--line-soft)]"
              style={{ boxShadow: "0 0 0 4px var(--card)" }}
              aria-hidden
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <Bar className="h-7 w-36" />
                <Bar className="mt-1.5 h-4 w-48 max-w-[60vw]" />
              </div>
              <Bar className="h-6 w-16 flex-none rounded-full" />
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Bar className="h-7 w-28 rounded-full" />
              <Bar className="h-7 w-24 rounded-full" />
            </div>
            <Bar className="mt-3 h-4 w-3/4" />
            <Bar className="mt-2 h-4 w-1/2" />
          </div>
        </section>

        {/* 프로필 수정 폼 카드 */}
        <section className="mt-3 rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)] p-5 sm:p-7">
          <Bar className="h-6 w-24" />
          <div className="mt-6 grid gap-6">
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="grid min-w-0 gap-1.5 sm:grid-rows-[20px_44px_18px]">
                <Bar className="h-5 w-16" />
                <Bar className="h-11 w-full rounded-xl" />
                <span aria-hidden className="hidden h-[18px] sm:block" />
              </div>
              <div className="grid min-w-0 gap-1.5 sm:grid-rows-[20px_44px_18px]">
                <Bar className="h-5 w-16" />
                <Bar className="h-11 w-full rounded-xl" />
                <Bar className="h-[18px] w-48 max-w-full" />
              </div>
            </div>
            <FieldSkeleton inputClassName="h-[124px] rounded-xl" />
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldSkeleton inputClassName="h-11 rounded-xl" />
              <FieldSkeleton inputClassName="h-11 rounded-xl" />
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Bar className="h-5 w-48 max-w-full" />
            <Bar className="h-11 w-full rounded-full sm:w-32" />
          </div>
        </section>

        {/* 로그아웃 행: 사이트 진입 시에만 */}
        {variant === "site" && (
          <section className="mt-3 rounded-3xl border-[1.5px] border-[var(--line)] bg-[var(--card)] px-5 py-3 sm:px-6">
            <div className="flex min-h-10 items-center gap-3">
              <div className="min-w-0 flex-1">
                <Bar className="h-5 w-20" />
                <Bar className="mt-1.5 h-4 w-44 max-w-[70vw]" />
              </div>
              <Bar className="h-5 w-5 flex-none rounded-md" />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
