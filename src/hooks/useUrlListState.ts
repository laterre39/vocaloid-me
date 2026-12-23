"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";

/**
 * 목록 상태(페이지·검색·필터)를 URL searchParams와 동기화한다.
 * 새로고침·공유·뒤로가기 시 상태가 초기화되던 문제(감사 16) 대응.
 *
 * router.push를 쓰면 페이지 RSC가 다시 렌더돼 이미 받아 둔 목록 데이터를
 * 재조회하므로, history API로 URL만 바꾸고 뒤로가기(popstate)는 직접
 * 받아 상태에 반영한다. Next의 useSearchParams는 초기값 읽기에만 쓴다.
 *
 * - 기본값(1페이지·빈 검색·전체 필터)은 파라미터를 지워 URL을 깨끗하게 둔다.
 * - 다른 파라미터(예: 플레이리스트 ?playlist= 딥링크)는 그대로 유지한다.
 * - 검색어 타이핑처럼 잦은 변경은 replace로 히스토리를 쌓지 않는다.
 * - 해시 딥링크(#playlist-…·#album-…)는 기본 유지하되, 수동 페이지 변경이나
 *   해시 점프를 소비할 때는 clearHash로 지워 ?page=와 충돌하지 않게 한다.
 */
export function useUrlParamsSync() {
  const searchParams = useSearchParams();
  const initialParamsRef = useRef(searchParams);

  const updateParams = useCallback(
    (
      updates: Record<string, string | null>,
      mode: "push" | "replace" = "push",
      options?: { clearHash?: boolean },
    ) => {
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      const query = next.toString();
      const url =
        (query
          ? `${window.location.pathname}?${query}`
          : window.location.pathname) +
        (options?.clearHash ? "" : window.location.hash);
      if (
        url !==
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      ) {
        window.history[mode === "push" ? "pushState" : "replaceState"](
          null,
          "",
          url,
        );
      }
    },
    [],
  );

  /** 뒤로/앞으로가기로 URL이 바뀌면 현재 파라미터를 콜백으로 넘긴다. */
  const onUrlChange = useCallback(
    (apply: (params: URLSearchParams) => void) => {
      const handler = () => apply(new URLSearchParams(window.location.search));
      window.addEventListener("popstate", handler);
      return () => window.removeEventListener("popstate", handler);
    },
    [],
  );

  return { initialParams: initialParamsRef.current, updateParams, onUrlChange };
}

/** URL에서 양의 정수 파라미터를 읽는다. 없거나 잘못됐으면 fallback. */
export function parsePageParam(value: string | null, fallback = 1): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

// useEffect 의존성 경고 없이 onUrlChange 구독을 거는 헬퍼.
export function useUrlChangeEffect(
  onUrlChange: ReturnType<typeof useUrlParamsSync>["onUrlChange"],
  apply: (params: URLSearchParams) => void,
) {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  useEffect(
    () => onUrlChange((params) => applyRef.current(params)),
    [onUrlChange],
  );
}
