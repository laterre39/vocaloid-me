"use client";

/**
 * 어드민 공통 UI — 승인된 어드민 목업 수치 이식.
 * 색은 사이트 토큰, 테두리는 1.5px 기준을 따른다.
 */

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useModalFocusTrap } from "@/hooks/useModalFocusTrap";
import {
  parsePageParam,
  useUrlChangeEffect,
  useUrlParamsSync,
} from "@/hooks/useUrlListState";
import { AnimatePresence } from "motion/react";
import { AnimatedOverlay } from "@/components/motion";

export const ADMIN_PAGE_SIZE = 10;

export function AdminPageHead({
  title,
  description,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  description: string;
  addLabel?: string;
  onAdd?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="mb-[18px] flex flex-wrap items-end gap-4">
      <div>
        <h1 className="flex items-center gap-2.5 text-[23px] font-extrabold tracking-[-0.03em] text-[var(--ink)] sm:text-[27px]">
          <span className="h-[9px] w-[9px] flex-none rounded-full bg-miku-400" aria-hidden />
          {title}
        </h1>
        <p className="ml-[19px] mt-[5px] text-sm text-[var(--muted)]">{description}</p>
      </div>
      {(addLabel || children) && (
        <div className="ml-auto flex flex-wrap gap-2">
          {children}
          {addLabel && onAdd && (
            <button type="button" onClick={onAdd} className="admin-btn admin-btn-primary">
              <Plus className="h-4 w-4" aria-hidden />
              {addLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export interface AdminFilterOption {
  value: string;
  label: string;
}

export function AdminToolbar({
  query,
  onQueryChange,
  placeholder,
  filters,
  filter,
  onFilterChange,
  total,
  selectedCount,
  onDeleteSelected,
  deleteLabel,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  placeholder: string;
  filters?: AdminFilterOption[];
  filter?: string;
  onFilterChange?: (value: string) => void;
  total: number;
  selectedCount?: number;
  onDeleteSelected?: () => void;
  deleteLabel?: string;
}) {
  return (
    <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
      <div className="relative w-full min-w-0 flex-1 max-[820px]:basis-full min-[821px]:min-w-[200px] min-[821px]:max-w-[360px]">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
          aria-hidden
        />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          aria-label="검색"
          className="admin-input pl-9"
        />
      </div>
      {filters && filters.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => onFilterChange?.(f.value)}
              className={`min-h-10 rounded-full border-[1.5px] px-[13px] text-[13px] font-semibold transition-colors ${
                filter === f.value
                  ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]"
                  : "border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      <span className="text-[13.5px] text-[var(--muted)]">
        {query.trim() || (filter && filter !== "전체") ? "검색·필터 결과" : "총"}{" "}
        <b className="text-[var(--ink)]">{total}</b>건
      </span>
      {selectedCount !== undefined && selectedCount > 0 && onDeleteSelected && (
        <button
          type="button"
          onClick={onDeleteSelected}
          className="admin-btn ml-auto !border-[var(--danger)]/40 text-[var(--danger-ink)] hover:!border-[var(--danger)]"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          {deleteLabel ?? `선택 삭제 (${selectedCount})`}
        </button>
      )}
    </div>
  );
}

export function AdminPanel({ children }: { children: ReactNode }) {
  return (
    <div className="admin-panel overflow-x-auto rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] max-[820px]:overflow-x-visible">
      {children}
    </div>
  );
}

export function AdminEmpty({
  message = "등록된 항목이 없습니다",
  searching = false,
  hint = "새 항목을 등록하세요.",
}: {
  message?: string;
  /** 검색·필터 적용 중이면 빈 상태 문구를 검색 결과 없음으로 바꾼다. */
  searching?: boolean;
  hint?: string;
}) {
  return (
    <div className="px-5 py-[52px] text-center text-[14.5px] text-[var(--muted)]">
      <b className="mb-1.5 block text-base text-[var(--ink)]">
        {searching ? "검색 결과가 없습니다" : message}
      </b>
      {searching ? "검색어나 필터를 바꿔 보세요." : hint}
    </div>
  );
}

export function AdminPager({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  // 페이지 전환 후 목록 상단으로 스크롤한다. 새 목록이 렌더된 뒤에
  // 스크롤해야 높이 변화로 취소되지 않는다.
  const goToPage = (nextPage: number) => {
    if (nextPage === page) return;
    onPageChange(nextPage);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const reduceMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        document.getElementById("admin-main-content")?.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start",
        });
      });
    });
  };
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
  const btn =
    "grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] text-sm font-semibold text-[var(--muted)] transition-colors hover:border-miku-400 hover:text-[var(--accent)] disabled:opacity-35 disabled:hover:border-[var(--line)] disabled:hover:text-[var(--muted)]";
  return (
    <nav className="flex items-center justify-center gap-1.5 pb-0.5 pt-4" aria-label="페이지">
      <button
        type="button"
        className={btn}
        disabled={page === 1}
        onClick={() => goToPage(page - 1)}
        aria-label="이전 페이지"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => goToPage(p)}
          aria-current={p === page ? "page" : undefined}
          className={
            p === page
              ? "grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-miku-400 bg-miku-400 text-sm font-bold text-miku-ink"
              : btn
          }
        >
          {p}
        </button>
      ))}
      <button
        type="button"
        className={btn}
        disabled={page === totalPages}
        onClick={() => goToPage(page + 1)}
        aria-label="다음 페이지"
      >
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </nav>
  );
}

export function AdminBadge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "mint" | "pink" | "warn" | "danger";
  children: ReactNode;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-[var(--chip-bg)] text-[var(--muted)]",
    mint: "bg-[var(--mint-chip)] text-[var(--accent)]",
    pink: "bg-[var(--mint-chip)] text-miku-pink-deep dark:text-miku-pink",
    warn: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    danger: "bg-[var(--danger)]/10 text-[var(--danger-ink)]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-[3px] text-xs font-bold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function AdminSwitch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[26px] w-11 flex-none rounded-full transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] disabled:opacity-50 ${
        checked ? "bg-miku-400" : "bg-[var(--line)]"
      }`}
    >
      <span
        className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[18px]" : ""
        }`}
      />
    </button>
  );
}

export function AdminRowActions({
  onEdit,
  onDelete,
  editLabel = "수정",
  deleteLabel = "삭제",
  itemName,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  /** 스크린리더용 항목명. 보이는 문구는 그대로 두고 접근 가능한 이름에만 붙인다. */
  itemName?: string;
}) {
  return (
    <div className="flex justify-end gap-1.5">
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={itemName ? `${itemName} ${editLabel}` : undefined}
          className="admin-small-btn"
        >
          {editLabel}
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={itemName ? `${itemName} ${deleteLabel}` : undefined}
          className="admin-small-btn admin-small-btn-danger"
        >
          {deleteLabel}
        </button>
      )}
    </div>
  );
}


export interface AdminMobileItem {
  key: string | number;
  /** 썸네일/아바타 등 왼쪽 미디어 */
  media?: ReactNode;
  title: ReactNode;
  /** 핵심 메타 첫 줄 (상태 배지 등) */
  meta?: ReactNode;
  /** 핵심 메타 두 번째 줄 (항상 표시, 펼치지 않아도 확인 가능) */
  meta2?: ReactNode;
  checked?: boolean;
  onCheck?: () => void;
  checkLabel?: string;
  /** 선택 불가 행(본인·관리자 등)은 체크박스를 비활성화해 보여준다 */
  checkDisabled?: boolean;
  /**
   * 비활성화된 체크박스·수정 버튼을 눌렀을 때 이유를 알리는 콜백.
   * 있으면 disabled 속성 대신 aria-disabled로 렌더해 클릭을 받을 수 있게 한다.
   */
  onDisabledAction?: () => void;
  /** 스크린리더용 항목명 (수정/삭제/펼치기 버튼 이름에 붙는다) */
  itemName?: string;
  /** 켜기/끄기 등 토글 (AdminSwitch) */
  toggle?: ReactNode;
  onEdit?: () => void;
  editLabel?: string;
  /** 수정(복구 등) 불가 행은 버튼을 비활성화해 보여준다 */
  editDisabled?: boolean;
  onDelete?: () => void;
  deleteLabel?: string;
  /** 있으면 행 탭 시 세부 필드 2열 그리드 + 수정/삭제 버튼이 펼쳐진다 */
  details?: { label: string; value: ReactNode }[];
}

/**
 * 모바일 전용 컴팩트 리스트 (820px 이하에서만 표시).
 * PC 표를 변환하지 않고 행마다 제목 한 줄 + 핵심 메타 두 줄을 항상 보여주며,
 * 나머지 세부 정보는 행 탭 또는 전체 펼치기로 본다.
 */
export function AdminMobileList({
  items,
  selectAll,
}: {
  items: AdminMobileItem[];
  selectAll?: {
    checked: boolean;
    indeterminate: boolean;
    onChange: (checked: boolean) => void;
    /** 선택 범위 문구 (현재 페이지 전체 선택으로 통일) */
    label?: string;
    /** 선택 가능한 행이 없을 때 비활성화 */
    disabled?: boolean;
  };
}) {
  const [expanded, setExpanded] = useState<Set<string | number>>(new Set());
  const toggleExpand = (key: string | number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const expandableKeys = items
    .filter((item) => item.details && item.details.length > 0)
    .map((item) => item.key);
  const allExpanded =
    expandableKeys.length > 0 && expandableKeys.every((key) => expanded.has(key));
  const toggleExpandAll = () =>
    setExpanded(allExpanded ? new Set() : new Set(expandableKeys));

  const iconBtn =
    "grid h-10 w-10 flex-none place-items-center rounded-[9px] border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--muted)] transition-colors hover:border-miku-400 hover:text-[var(--accent)]";

  return (
    <div className="min-[821px]:hidden">
      {(selectAll || expandableKeys.length > 0) && (
        <div className="flex items-center gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
          {selectAll && (
            <label className="flex min-w-0 items-center gap-2 text-[12.5px] font-bold text-[var(--muted)]">
              <AdminSelectAllCheckbox
                checked={selectAll.checked}
                indeterminate={selectAll.indeterminate}
                onChange={selectAll.onChange}
                disabled={selectAll.disabled}
                ariaLabel={selectAll.label ?? "현재 페이지 전체 선택"}
              />
              <span className="truncate">{selectAll.label ?? "현재 페이지 전체 선택"}</span>
            </label>
          )}
          {expandableKeys.length > 0 && (
            <button
              type="button"
              onClick={toggleExpandAll}
              aria-expanded={allExpanded}
              className="ml-auto flex flex-none items-center gap-1 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-[12.5px] font-bold text-[var(--muted)] transition-colors hover:border-miku-400 hover:text-[var(--accent)]"
            >
              {allExpanded ? "전체 접기" : "전체 펼치기"}
              <ChevronDown
                className={`h-4 w-4 transition-transform ${allExpanded ? "rotate-180" : ""}`}
                aria-hidden
              />
            </button>
          )}
        </div>
      )}
      <ul className="divide-y divide-[var(--line)]">
        {items.map((item) => {
          const isOpen = expanded.has(item.key);
          const expandable = !!item.details && item.details.length > 0;
          const main = (
            <>
              <span className="block truncate text-sm font-bold text-[var(--ink)]">
                {item.title}
              </span>
              {item.meta && (
                <span className="mt-[3px] flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-[1.55] text-[var(--muted)]">
                  {item.meta}
                </span>
              )}
              {item.meta2 && (
                <span className="mt-[2px] flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-[1.55] text-[var(--muted)]">
                  {item.meta2}
                </span>
              )}
            </>
          );
          return (
            <li
              key={item.key}
              className={item.checked ? "bg-[var(--mint-chip)]/60" : undefined}
            >
              <div className="flex items-center gap-2.5 px-3.5 py-3">
                {item.onCheck && (
                  <input
                    type="checkbox"
                    checked={!!item.checked}
                    onChange={
                      item.checkDisabled && item.onDisabledAction
                        ? () => {}
                        : item.onCheck
                    }
                    onClick={
                      item.checkDisabled && item.onDisabledAction
                        ? (event) => {
                            event.preventDefault();
                            item.onDisabledAction?.();
                          }
                        : undefined
                    }
                    disabled={item.checkDisabled && !item.onDisabledAction}
                    aria-disabled={item.checkDisabled || undefined}
                    aria-label={item.checkLabel ?? "선택"}
                    className={`h-6 w-6 flex-none accent-miku-400 disabled:cursor-not-allowed disabled:opacity-40 ${
                      item.checkDisabled
                        ? "cursor-not-allowed opacity-40"
                        : "cursor-pointer"
                    }`}
                  />
                )}
                {item.media}
                {expandable ? (
                  <button
                    type="button"
                    onClick={() => toggleExpand(item.key)}
                    aria-expanded={isOpen}
                    aria-label={
                      item.itemName
                        ? `${item.itemName} ${isOpen ? "접기" : "펼치기"}`
                        : undefined
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    {main}
                  </button>
                ) : (
                  <div className="min-w-0 flex-1">{main}</div>
                )}
                {item.toggle}
                {expandable ? (
                  <button
                    type="button"
                    onClick={() => toggleExpand(item.key)}
                    aria-expanded={isOpen}
                    aria-label={
                      item.itemName
                        ? `${item.itemName} ${isOpen ? "접기" : "펼치기"}`
                        : isOpen
                          ? "접기"
                          : "펼치기"
                    }
                    className="grid h-10 w-10 flex-none place-items-center text-[var(--muted)]"
                  >
                    <ChevronDown
                      className={`h-5 w-5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </button>
                ) : (
                  <>
                    {item.onEdit && (
                      <button
                        type="button"
                        onClick={
                          item.editDisabled
                            ? item.onDisabledAction
                            : item.onEdit
                        }
                        disabled={item.editDisabled && !item.onDisabledAction}
                        aria-disabled={item.editDisabled || undefined}
                        aria-label={item.itemName ? `${item.itemName} ${item.editLabel ?? "수정"}` : (item.editLabel ?? "수정")}
                        className={`${iconBtn} ${item.editDisabled ? "cursor-not-allowed opacity-40" : ""}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                    {item.onDelete && (
                      <button
                        type="button"
                        onClick={item.onDelete}
                        aria-label={item.itemName ? `${item.itemName} ${item.deleteLabel ?? "삭제"}` : (item.deleteLabel ?? "삭제")}
                        className={`${iconBtn} hover:!border-[var(--danger)] hover:!text-[var(--danger-ink)]`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                  </>
                )}
              </div>
              {expandable && isOpen && (
                <div className="px-3.5 pb-3.5">
                  <dl className="grid grid-cols-2 gap-x-3.5 gap-y-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
                    {item.details!.map((detail) => (
                      <div key={detail.label} className="min-w-0">
                        <dt className="mb-0.5 text-[11px] font-bold text-[var(--muted)]">
                          {detail.label}
                        </dt>
                        <dd className="break-words text-[12.5px] text-[var(--ink)]">
                          {detail.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {(item.onEdit || item.onDelete) && (
                    <div className="mt-2.5 flex gap-2">
                      {item.onEdit && (
                        <button
                          type="button"
                          onClick={
                            item.editDisabled
                              ? item.onDisabledAction
                              : item.onEdit
                          }
                          disabled={
                            item.editDisabled && !item.onDisabledAction
                          }
                          aria-disabled={item.editDisabled || undefined}
                          aria-label={
                            item.itemName
                              ? `${item.itemName} ${item.editLabel ?? "수정"}`
                              : undefined
                          }
                          className={`admin-small-btn flex-1 !min-h-10 ${
                            item.editDisabled
                              ? "cursor-not-allowed opacity-40"
                              : ""
                          }`}
                        >
                          {item.editLabel ?? "수정"}
                        </button>
                      )}
                      {item.onDelete && (
                        <button
                          type="button"
                          onClick={item.onDelete}
                          aria-label={
                            item.itemName
                              ? `${item.itemName} ${item.deleteLabel ?? "삭제"}`
                              : undefined
                          }
                          className="admin-small-btn admin-small-btn-danger flex-1 !min-h-10"
                        >
                          {item.deleteLabel ?? "삭제"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 전체선택 체크박스: 일부만 선택되면 indeterminate(—) 표시 */
export function AdminSelectAllCheckbox({
  checked,
  indeterminate,
  onChange,
  ariaLabel = "현재 페이지 전체 선택",
  className = "h-6 w-6 cursor-pointer",
  disabled,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="checkbox"
      ref={(el) => {
        if (el) el.indeterminate = indeterminate && !checked;
      }}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={ariaLabel}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-40`}
      style={{ accentColor: "var(--accent)" }}
    />
  );
}

function objectParticle(name: string): string {
  const last = name.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0 ? "을" : "를";
  }
  return "를";
}

/** 확인 모달 (브라우저 confirm 대체). 기본값은 삭제 확인이며, 복구 등 다른 동작은 라벨·톤을 바꿔 쓴다. */
export function AdminConfirmModal({
  open,
  title,
  targetName,
  description,
  loading,
  error,
  confirmLabel = "삭제",
  loadingLabel = "삭제 중...",
  confirmTone = "danger",
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  targetName?: string;
  description?: string;
  loading?: boolean;
  error?: string | null;
  confirmLabel?: string;
  loadingLabel?: string;
  confirmTone?: "danger" | "primary";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <AdminConfirmModalPanel
          key="admin-confirm-modal"
          title={title}
          targetName={targetName}
          description={description}
          loading={loading}
          error={error}
          confirmLabel={confirmLabel}
          loadingLabel={loadingLabel}
          confirmTone={confirmTone}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      )}
    </AnimatePresence>
  );
}

function AdminConfirmModalPanel({
  title,
  targetName,
  description,
  loading,
  error,
  confirmLabel = "삭제",
  loadingLabel = "삭제 중...",
  confirmTone = "danger",
  onCancel,
  onConfirm,
}: {
  title: string;
  targetName?: string;
  description?: string;
  loading?: boolean;
  error?: string | null;
  confirmLabel?: string;
  loadingLabel?: string;
  confirmTone?: "danger" | "primary";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const trapRef = useModalFocusTrap<HTMLDivElement>();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // 폼 모달 안에 겹친 확인 모달(화이트리스트 삭제 등)에서 ESC가
      // 아래 폼 모달까지 닫지 않게 캡처 단계에서 가로채 전파를 막는다.
      e.stopPropagation();
      if (!loading) onCancel();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [loading, onCancel]);

  return (
    <AnimatedOverlay
      panelRef={trapRef}
      onBackdropClick={loading ? undefined : onCancel}
      backdropClassName="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-5"
      panelRole="dialog"
      panelAriaLabel={title}
      panelClassName="w-full max-w-[560px] rounded-t-[18px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-6 shadow-2xl sm:rounded-[18px]"
    >
        <h2 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">{title}</h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--muted)]">
          {targetName && (
            <>
              <b className="text-[var(--ink)]">{targetName}</b>
              {objectParticle(targetName)}{" "}
            </>
          )}
          {description ??
            "삭제하시겠습니까? 복구 관리로 이동하며 관리자가 복구할 수 있습니다."}
        </p>
        {error && (
          <p className="mt-3 rounded-[10px] bg-[var(--danger)]/10 px-3.5 py-2.5 text-sm font-medium text-[var(--danger-ink)]">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="admin-btn" disabled={loading}>
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`admin-btn ${confirmTone === "primary" ? "admin-btn-primary" : "admin-btn-danger"}`}
          >
            {loading ? loadingLabel : confirmLabel}
          </button>
        </div>
    </AnimatedOverlay>
  );
}

/** 등록/수정 모달 껍데기 */
export function AdminFormModal({
  open,
  title,
  description,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && (
        <AdminFormModalPanel
          key="admin-form-modal"
          title={title}
          description={description}
          onClose={onClose}
          wide={wide}
        >
          {children}
        </AdminFormModalPanel>
      )}
    </AnimatePresence>
  );
}

/**
 * 폼 입력 상태 직렬화 — 모달을 열 때와 닫으려 할 때를 비교해 변경 여부를 판정한다.
 * 검색 입력(앨범 검색·화이트리스트 검색)과 목록 선택 체크박스는
 * 저장 대상 입력값이 아니므로 제외한다.
 */
function serializeFormState(root: HTMLElement | null): string {
  if (!root) return "";
  const fields = root.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLElement
  >('input, textarea, select, [role="switch"]');
  const parts: string[] = [];
  fields.forEach((field) => {
    const placeholder = field.getAttribute("placeholder") ?? "";
    if (placeholder.includes("검색")) return;
    const ariaLabel = field.getAttribute("aria-label") ?? "";
    if (ariaLabel.endsWith("선택")) return;
    if (field.getAttribute("role") === "switch") {
      parts.push(`switch:${field.getAttribute("aria-checked") ?? ""}`);
      return;
    }
    const input = field as HTMLInputElement;
    parts.push(
      [
        field.tagName,
        input.type ?? "",
        input.name ?? "",
        input.value ?? "",
        input.checked ? "1" : "0",
      ].join(":"),
    );
  });
  return parts.join("|");
}

function AdminFormModalPanel({
  title,
  description,
  onClose,
  children,
  wide,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const trapRef = useModalFocusTrap<HTMLDivElement>({ initialFocus: "firstField" });
  const contentRef = useRef<HTMLDivElement | null>(null);
  const initialStateRef = useRef<string | null>(null);
  const [confirmingClose, setConfirmingClose] = useState(false);

  // 오버레이는 포털 마운트 후 렌더되므로, 콘텐츠가 DOM에 붙는 시점에 초기값을 찍는다.
  const setContentRef = useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node;
    if (node && initialStateRef.current === null) {
      initialStateRef.current = serializeFormState(node);
    }
  }, []);

  const isDirty = useCallback(
    () =>
      initialStateRef.current !== null &&
      serializeFormState(contentRef.current) !== initialStateRef.current,
    [],
  );

  // 입력값이 바뀌었으면 확인창을 거치고, 아니면 바로 닫는다.
  const requestClose = useCallback(() => {
    if (isDirty()) {
      setConfirmingClose(true);
    } else {
      onClose();
    }
  }, [isDirty, onClose]);

  useEffect(() => {
    if (confirmingClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmingClose, requestClose]);

  // 폼 안 취소 버튼은 각 화면이 직접 onClose를 호출하므로 캡처 단계에서 가로챈다.
  const onContentClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    const button = (e.target as HTMLElement).closest("button");
    if (!button || button.textContent?.trim() !== "취소") return;
    if (!isDirty()) return;
    e.preventDefault();
    e.stopPropagation();
    setConfirmingClose(true);
  };

  return (
    <>
      <AnimatedOverlay
        panelRef={trapRef}
        onBackdropClick={requestClose}
        backdropClassName="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-5"
        panelRole="dialog"
        panelAriaLabel={title}
        panelClassName={`max-h-[92dvh] w-full overflow-y-auto rounded-t-[18px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-6 shadow-2xl sm:rounded-[18px] ${
          wide ? "max-w-2xl" : "max-w-[560px]"
        }`}
      >
        <div className="mb-1.5 flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">{title}</h2>
            {description && <p className="mt-1 text-[13.5px] text-[var(--muted)]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={`${title} 닫기`}
            className="grid h-10 w-10 flex-none place-items-center rounded-[10px] border-[1.5px] border-[var(--line)] bg-[var(--card)] text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
          >
            <X className="h-[19px] w-[19px]" aria-hidden />
          </button>
        </div>
        <div ref={setContentRef} onClickCapture={onContentClickCapture}>
          {children}
        </div>
      </AnimatedOverlay>
      <AnimatePresence>
        {confirmingClose && (
          <AdminFormCloseConfirm
            key="admin-form-close-confirm"
            onKeep={() => setConfirmingClose(false)}
            onDiscard={onClose}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** 입력값이 바뀐 폼을 닫으려 할 때의 확인창. 바깥 클릭·ESC는 입력으로 돌아간다. */
function AdminFormCloseConfirm({
  onKeep,
  onDiscard,
}: {
  onKeep: () => void;
  onDiscard: () => void;
}) {
  const trapRef = useModalFocusTrap<HTMLDivElement>();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onKeep();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onKeep]);

  return (
    <AnimatedOverlay
      panelRef={trapRef}
      onBackdropClick={onKeep}
      backdropClassName="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-5"
      panelRole="dialog"
      panelAriaLabel="입력 내용을 버리시겠습니까?"
      panelClassName="w-full max-w-[440px] rounded-t-[18px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-6 shadow-2xl sm:rounded-[18px]"
    >
      <h2 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
        입력 내용을 버리시겠습니까?
      </h2>
      <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--muted)]">
        입력 내용이 사라집니다.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onKeep} className="admin-btn">
          계속 입력
        </button>
        <button type="button" onClick={onDiscard} className="admin-btn admin-btn-danger">
          닫기
        </button>
      </div>
    </AnimatedOverlay>
  );
}

export function AdminField({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  /**
   * 입력란이 래퍼 안에 중첩된 경우(검색+버튼, 컬러 피커+텍스트 등)
   * 연결할 입력란의 id를 직접 지정한다. 단일 입력란 자식은 자동 연결된다.
   */
  htmlFor?: string;
  children: ReactNode;
}) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const labelClassName =
    "mb-[7px] block text-[13px] font-bold text-[var(--ink)]";
  // 설명(hint)은 라벨 옆이 아니라 입력란 아래에 둔다. 라벨 옆에 두면
  // 설명이 길 때 줄바꿈돼 한 줄 두 칸 배치에서 입력란 높이가 어긋난다.
  const labelContent = <>{label}</>;

  // 자식이 단일 입력 요소면 id를 심어 label htmlFor와 연결한다.
  // (라벨 클릭 시 입력란으로 이동하고 스크린리더 이름이 붙는다.)
  let targetId = htmlFor;
  let content = children;
  if (
    !targetId &&
    isValidElement(children) &&
    typeof children.type === "string" &&
    ["input", "select", "textarea"].includes(children.type)
  ) {
    const child = children as ReactElement<{ id?: string }>;
    targetId = child.props.id ?? `admin-field-${generatedId}`;
    if (!child.props.id) {
      content = cloneElement(child, { id: targetId });
    }
  }

  return (
    <div className="mt-4 min-w-0">
      {targetId ? (
        <label htmlFor={targetId} className={labelClassName}>
          {labelContent}
        </label>
      ) : (
        // 연결할 단일 입력란이 없는 그룹 라벨(라디오 묶음 등)은
        // 잘못된 htmlFor를 만들지 않고 텍스트로만 표시한다.
        <span className={labelClassName}>{labelContent}</span>
      )}
      {content}
      {hint && (
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}

export function AdminToggleField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="mt-4 flex items-center gap-3 rounded-[11px] border-[1.5px] border-[var(--line)] px-[15px] py-[13px]">
      <div className="flex-1">
        <b className="block text-sm text-[var(--ink)]">{label}</b>
        {hint && <span className="text-[12.5px] text-[var(--muted)]">{hint}</span>}
      </div>
      <AdminSwitch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export function AdminError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="mt-4 rounded-[10px] bg-[var(--danger)]/10 px-3.5 py-2.5 text-sm font-medium text-[var(--danger-ink)]">
      {error}
    </p>
  );
}

/**
 * 검색·필터·페이지네이션 상태 훅.
 * searchText: 행에서 검색 대상 문자열을 뽑는 함수.
 * passFilter: 필터 값 기준 통과 여부 (없으면 전체).
 */
export function useAdminList<T>(
  rows: T[],
  searchText: (row: T) => string,
  passFilter?: (row: T, filter: string) => boolean,
  /**
   * 검색·필터·페이지가 바뀔 때 호출된다. 선택 상태를 여기서 비우면
   * 화면에 보이지 않는 항목이 선택된 채 삭제되는 일을 막을 수 있다.
   */
  onListChange?: () => void,
) {
  // 검색·필터·페이지를 URL(?q=&filter=&page=)과 동기화한다 (감사 16).
  // 어드민 목록 11개가 이 훅을 공유하므로 여기서 한 번에 적용된다.
  const { initialParams, updateParams, onUrlChange } = useUrlParamsSync();
  const [query, setQuery] = useState(() => initialParams.get("q") ?? "");
  const [filter, setFilter] = useState(
    () => initialParams.get("filter") ?? "전체",
  );
  const [page, setPage] = useState(() =>
    parsePageParam(initialParams.get("page")),
  );
  const onListChangeRef = useRef(onListChange);
  onListChangeRef.current = onListChange;
  useUrlChangeEffect(onUrlChange, (params) => {
    setQuery(params.get("q") ?? "");
    setFilter(params.get("filter") ?? "전체");
    setPage(parsePageParam(params.get("page")));
    onListChangeRef.current?.();
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (passFilter && !passFilter(row, filter)) return false;
      if (!q) return true;
      return searchText(row).toLowerCase().includes(q);
    });
    // searchText/passFilter는 렌더마다 새로 만들어질 수 있어 의존성에서 제외
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, query, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ADMIN_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice(
    (safePage - 1) * ADMIN_PAGE_SIZE,
    safePage * ADMIN_PAGE_SIZE,
  );

  return {
    query,
    setQuery: (value: string) => {
      setQuery(value);
      setPage(1);
      // 타이핑마다 히스토리를 쌓지 않게 replace로 반영한다.
      updateParams({ q: value || null, page: null }, "replace");
      onListChange?.();
    },
    filter,
    setFilter: (value: string) => {
      setFilter(value);
      setPage(1);
      updateParams({ filter: value === "전체" ? null : value, page: null });
      onListChange?.();
    },
    page: safePage,
    setPage: (value: number) => {
      setPage(value);
      updateParams({ page: value <= 1 ? null : String(value) });
      onListChange?.();
    },
    totalPages,
    filtered,
    pageRows,
    isFiltered: query.trim() !== "" || filter !== "전체",
  };
}

/** API 에러 메시지 추출 */
export async function adminErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const data = await response.json().catch(() => null);
  return data?.message ? `${fallback} (${data.message})` : fallback;
}

/**
 * 대시보드 빠른 등록(?new=1)으로 들어오면 등록 모달을 바로 열고
 * 파라미터를 지워 새로고침·뒤로가기 시 다시 열리지 않게 한다.
 */
export function useAutoOpenCreate(openCreate: () => void) {
  const { initialParams, updateParams } = useUrlParamsSync();
  const openRef = useRef(openCreate);
  openRef.current = openCreate;
  const handledRef = useRef(false);
  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    if (initialParams.get("new") === "1") {
      openRef.current();
      updateParams({ new: null }, "replace");
    }
    // 최초 진입 시 한 번만 판단한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
