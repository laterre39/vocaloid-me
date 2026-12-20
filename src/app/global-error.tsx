"use client";

/**
 * 루트 레이아웃 자체 오류 시 표시되는 전역 에러 화면.
 * 레이아웃·전역 CSS를 쓸 수 없어 html/body를 직접 렌더링하고,
 * 사이트 언어(민트 밴드 + 피아노롤 격자 패널 + 중앙 카드)만
 * 최소 인라인 스타일로 재현한다. 다크모드는 시스템 설정만 따른다.
 */
import { useEffect } from "react";

const themeStyle = `
  :root {
    --ge-bg: #ffffff;
    --ge-band: #e9f7f5;
    --ge-card: #ffffff;
    --ge-line: #d3dada;
    --ge-ink: #14181a;
    --ge-muted: #5f6a6e;
    --ge-grid: rgb(31 122 115 / 0.1);
    --ge-grid-strong: rgb(31 122 115 / 0.16);
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --ge-bg: #0f0f0f;
      --ge-band: #0d2422;
      --ge-card: #1c1c1c;
      --ge-line: #3a3a3a;
      --ge-ink: #f2f4f4;
      --ge-muted: #a7b0b3;
      --ge-grid: rgb(57 197 187 / 0.09);
      --ge-grid-strong: rgb(57 197 187 / 0.15);
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; }
`;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="ko">
      <body
        style={{
          backgroundColor: "var(--ge-bg)",
          color: "var(--ge-ink)",
          fontFamily:
            '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        }}
      >
        <style>{themeStyle}</style>
        <main
          style={{
            display: "flex",
            minHeight: "100dvh",
            alignItems: "center",
            justifyContent: "center",
            padding: "56px 16px",
          }}
        >
          <section
            style={{
              width: "100%",
              maxWidth: 448,
              overflow: "hidden",
              borderRadius: 18,
              border: "1.5px solid var(--ge-line)",
              backgroundColor: "var(--ge-band)",
              backgroundImage:
                "linear-gradient(var(--ge-grid-strong) 1px, transparent 1px), linear-gradient(90deg, var(--ge-grid) 1px, transparent 1px), linear-gradient(var(--ge-grid) 1px, transparent 1px)",
              backgroundSize: "100% 96px, 48px 100%, 100% 24px",
              padding: "32px 16px",
            }}
          >
            <div
              style={{
                borderRadius: 16,
                border: "1.5px solid var(--ge-line)",
                backgroundColor: "var(--ge-card)",
                padding: "32px 24px",
                textAlign: "center",
              }}
            >
              <p
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                }}
              >
                <svg viewBox="0 0 56 56" width="40" height="40" aria-hidden focusable="false">
                  <rect width="56" height="56" rx="14" fill="#39C5BB" />
                  <rect x="13" y="13" width="9" height="30" rx="4.5" fill="#111" />
                  <rect x="25" y="18" width="9" height="20" rx="4.5" fill="#fff" />
                  <rect x="37" y="23" width="9" height="10" rx="4.5" fill="#ff7bac" />
                </svg>
                <span>
                  Vocaloid<span style={{ color: "#39c5bb" }}>.me</span>
                </span>
              </p>
              <div
                aria-hidden
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 52,
                  height: 52,
                  margin: "24px auto 0",
                  borderRadius: "50%",
                  backgroundColor: "rgb(239 68 68 / 0.1)",
                  color: "#ef4444",
                  fontSize: 26,
                  fontWeight: 800,
                }}
              >
                !
              </div>
              <h1 style={{ margin: "16px 0 0", fontSize: 19, fontWeight: 700 }}>
                오류가 발생했습니다
              </h1>
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: 13,
                  lineHeight: 1.6,
                  color: "var(--ge-muted)",
                }}
              >
                서비스 이용 중 예상치 못한 문제가 발생했습니다.
                <br />
                잠시 후 다시 시도해주세요.
              </p>
              <div style={{ marginTop: 24, display: "grid", gap: 10 }}>
                <button
                  onClick={reset}
                  style={{
                    width: "100%",
                    padding: "14px 16px",
                    borderRadius: 12,
                    border: "1.5px solid #39c5bb",
                    backgroundColor: "#39c5bb",
                    color: "#04211e",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  다시 시도
                </button>
                <button
                  onClick={() => {
                    window.location.href = "/";
                  }}
                  style={{
                    width: "100%",
                    padding: "14px 16px",
                    borderRadius: 12,
                    border: "1.5px solid var(--ge-line)",
                    color: "var(--ge-ink)",
                    fontSize: 15,
                    fontWeight: 700,
                    backgroundColor: "transparent",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  홈으로
                </button>
              </div>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
