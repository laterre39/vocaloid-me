'use client';

import { useCallback, useEffect, useState } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * 모달 포커스 트랩 공용 훅.
 * 오버레이 루트(또는 다이얼로그 패널)에 콜백 ref를 붙이면:
 * - 포털이 실제로 DOM에 마운트된 뒤에야 트랩이 실행된다.
 *   (AnimatedOverlay는 첫 렌더에서 null을 반환하고 마운트 후 body 포털로
 *    렌더되므로, 일반 ref + 마운트 effect로는 ref가 비어 있어 트랩이
 *    영영 실행되지 않았다. 콜백 ref로 노드 연결 시점을 상태로 받아
 *    그때 effect를 돌린다.)
 * - 열릴 때 다이얼로그 패널 자체로 포커스 이동 (버튼 포커스 링이 처음부터 보이지 않게)
 * - Tab/Shift+Tab이 모달 안에서만 순환
 * - 배경 요소에 inert 적용 (모달 조상의 형제들)
 * - 닫힐 때 열기 전 포커스 위치로 복귀
 * Escape 닫기는 각 모달의 기존 핸들러를 유지한다.
 *
 * 겹친 모달(생일+홍보, 폼+닫기 확인 등)에서는 나중에 열린 트랩이
 * 먼저 열린 모달까지 inert로 만들어 위 모달만 조작 가능하게 하고,
 * 위 모달이 닫히면 그 inert만 풀려 아래 모달이 다시 살아난다.
 * 이미 inert인 요소는 건드리지 않으므로 해제 순서가 꼬이지 않는다.
 */
export function useModalFocusTrap<T extends HTMLElement>(options?: {
  /** 'firstField'면 첫 입력란으로 포커스 (어드민 폼 모달용). 기본은 패널. */
  initialFocus?: 'panel' | 'firstField';
}) {
  const [root, setRoot] = useState<T | null>(null);
  const ref = useCallback((node: T | null) => {
    setRoot(node);
  }, []);
  const initialFocus = options?.initialFocus;

  useEffect(() => {
    if (!root) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;

    // 배경 inert: 루트에서 body까지 올라가며 각 단계의 형제를 비활성화
    const inerted: HTMLElement[] = [];
    let node: HTMLElement | null = root;
    while (node && node !== document.body) {
      const parent: HTMLElement | null = node.parentElement;
      if (parent) {
        for (const sibling of Array.from(parent.children)) {
          if (sibling !== node && sibling instanceof HTMLElement) {
            // 어드민 토스트 뷰포트는 모달 위에서도 읽히고 닫을 수 있어야 한다.
            if (sibling.hasAttribute('data-admin-toast-viewport')) continue;
            if (!sibling.hasAttribute('inert')) {
              sibling.setAttribute('inert', '');
              inerted.push(sibling);
            }
          }
        }
      }
      node = parent;
    }

    const getFocusable = () =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => {
          if (el.closest('[inert]')) return false;
          // offsetParent가 null인 고정 위치 요소도 보이므로 rect로 함께 판정한다.
          return el.offsetParent !== null || el.getClientRects().length > 0;
        },
      );

    // 첫 버튼으로 포커스를 보내면 포커스 링이 열린 직후부터 보인다.
    // 패널(tabIndex=-1)로 보내고, Tab을 눌렀을 때 첫 요소로 이동한다.
    const panel =
      root.getAttribute('role') === 'dialog'
        ? root
        : root.querySelector<HTMLElement>('[role="dialog"]');
    const initialTarget = panel ?? root;
    if (!initialTarget.hasAttribute('tabindex')) {
      initialTarget.setAttribute('tabindex', '-1');
    }
    // 어드민 폼 모달은 열자마자 바로 타이핑할 수 있게 첫 입력란으로 보낸다.
    // 숨은 라디오(display:none)처럼 보이지 않는 입력란은 건너뛴다.
    const firstField =
      initialFocus === 'firstField'
        ? Array.from(
            root.querySelectorAll<HTMLElement>(
              'input:not([disabled]):not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), select:not([disabled]), textarea:not([disabled])',
            ),
          ).find(
            (el) => el.offsetParent !== null || el.getClientRects().length > 0,
          ) ?? null
        : null;
    (firstField ?? initialTarget).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      // 겹친 모달 중 아래쪽 트랩은 위 모달이 열려 있는 동안 inert 상태라
      // 포커스가 자기 안에 있을 수 없다. 포커스가 밖에 있으면 개입하지 않아
      // 위쪽 트랩만 Tab을 처리하게 한다.
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !root.contains(active)) return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = focusable[0];
      const lastEl = focusable[focusable.length - 1];
      if (!focusable.includes(active)) {
        // 패널 자체에 포커스가 있는 상태: Tab은 첫 요소, Shift+Tab은 마지막 요소로.
        e.preventDefault();
        (e.shiftKey ? lastEl : firstEl).focus();
      } else if (e.shiftKey && active === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && active === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      for (const el of inerted) el.removeAttribute('inert');
      // 열기 전 요소가 아직 문서에 있고 inert가 풀렸을 때만 복귀한다.
      // (겹친 모달이 닫히는 경우 아래 모달 안 요소로 돌아간다.)
      if (
        previouslyFocused &&
        previouslyFocused.isConnected &&
        !previouslyFocused.closest('[inert]')
      ) {
        previouslyFocused.focus();
      }
    };
  }, [root, initialFocus]);

  return ref;
}
