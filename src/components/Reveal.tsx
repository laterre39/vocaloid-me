'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** 스크롤 진입 시 가볍게 떠오르는 래퍼. reduced-motion에서는 CSS가 무효화한다. */
export function Reveal({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.classList.add('is-visible');
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      // 섹션 전체를 감싸는 래퍼는 뷰포트보다 훨씬 길 수 있어 비율 임계값을
      // 쓰면 영원히 도달하지 못할 수 있다. 하단 8% 지점을 지나면 표시한다.
      { threshold: 0, rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${className}`}>
      {children}
    </div>
  );
}
