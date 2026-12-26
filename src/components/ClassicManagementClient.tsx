"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import Image from "next/image";
import { handleYouTubeThumbLoad } from "@/lib/youtubeThumbnail";
import { normalizeYouTubeVideoId } from "@/lib/validation";
import {
  classicPeriodKey,
  classicPeriodLabel,
  compareClassicPeriodsDesc,
  parseClassicPeriodKey,
  type ClassicPeriod,
} from "@/lib/classicPeriod";
import {
  AdminBadge,
  AdminConfirmModal,
  AdminEmpty,
  AdminError,
  AdminField,
  AdminFormModal,
  AdminMobileList,
  AdminPageHead,
  AdminSelectAllCheckbox,
  AdminPager,
  AdminPanel,
  AdminRowActions,
  AdminToolbar,
  adminErrorMessage,
  useAdminList,
  useAutoOpenCreate,
} from "@/components/admin/AdminUI";
import { adminToast, adminToastTarget } from "@/components/admin/AdminToast";

export interface VocaClassic {
  id: number;
  year: number;
  half: number;
  rank: number;
  video_id: string;
  is_featured: boolean;
  title?: string | null;
  author?: string | null;
}

const classicLabel = (classic: VocaClassic) =>
  classic.title?.trim() || classic.video_id;
const periodOf = (classic: VocaClassic): ClassicPeriod => ({
  year: classic.year,
  half: classic.half as 1 | 2,
});
const sortClassics = (rows: VocaClassic[]) =>
  [...rows].sort(
    (a, b) =>
      compareClassicPeriodsDesc(periodOf(a), periodOf(b)) || a.rank - b.rank,
  );

const checkboxClass = "h-6 w-6 cursor-pointer";
const currentYear = new Date().getFullYear();

export default function ClassicManagementClient({
  initialClassics,
}: {
  initialClassics: VocaClassic[];
}) {
  const router = useRouter();
  const [classics, setClassics] = useState(() => sortClassics(initialClassics));
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentClassic, setCurrentClassic] = useState<VocaClassic | null>(null);
  const [formData, setFormData] = useState({
    year: String(currentYear),
    half: "1",
    rank: "1",
    videoId: "",
  });
  const [loading, setLoading] = useState(false);
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [featuredPick, setFeaturedPick] = useState<ClassicPeriod | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    ids: number[];
    name: string;
  } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    year: String(currentYear),
    half: "1",
    startRank: "1",
    text: "",
  });
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkMetas, setBulkMetas] = useState<
    Record<string, { title: string | null; author: string | null }>
  >({});

  useEffect(() => {
    setClassics(sortClassics(initialClassics));
  }, [initialClassics]);

  const periods = useMemo(() => {
    const map = new Map<string, ClassicPeriod & { isFeatured: boolean }>();
    for (const classic of classics) {
      const period = periodOf(classic);
      const key = classicPeriodKey(period);
      const existing = map.get(key);
      if (existing) existing.isFeatured ||= classic.is_featured;
      else map.set(key, { ...period, isFeatured: classic.is_featured });
    }
    return [...map.values()].sort(compareClassicPeriodsDesc);
  }, [classics]);
  const featuredPeriod = periods.find((period) => period.isFeatured) ?? null;
  const featuredYears = [...new Set(periods.map((period) => period.year))];
  // 선택했던 연도의 곡이 전부 삭제·이동하면 선택 상태가 사라진 기간을
  // 가리킨 채 남아 연도 select·버튼·경고가 옛 값을 표시한다. 그런 선택은
  // 버리고 현재 노출 기간(없으면 최신 기간)으로 되돌린다. 연도는 남아 있고
  // 반대 반기만 비어 있는 경우는 사용자가 직접 고른 상태라 유지한다.
  const validFeaturedPick =
    featuredPick && featuredYears.includes(featuredPick.year)
      ? featuredPick
      : null;
  const featuredSelection: ClassicPeriod | null =
    validFeaturedPick ?? featuredPeriod ?? periods[0] ?? null;

  // 곡이 있던 기간이 삭제·이동으로 사라졌는데 그 기간을 선택 중이었다면
  // 선택을 초기화한다. (연도가 남아 있어 위 검사만으로는 걸러지지 않는 경우)
  const prevPeriodKeysRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const keys = new Set(periods.map((period) => classicPeriodKey(period)));
    const prevKeys = prevPeriodKeysRef.current;
    if (
      featuredPick &&
      prevKeys?.has(classicPeriodKey(featuredPick)) &&
      !keys.has(classicPeriodKey(featuredPick))
    ) {
      setFeaturedPick(null);
    }
    prevPeriodKeysRef.current = keys;
  }, [periods, featuredPick]);
  const featuredSelectionHasSongs =
    featuredSelection !== null &&
    periods.some(
      (period) =>
        classicPeriodKey(period) === classicPeriodKey(featuredSelection),
    );
  const featuredSelectionIsCurrent =
    featuredSelection !== null &&
    featuredPeriod !== null &&
    classicPeriodKey(featuredSelection) === classicPeriodKey(featuredPeriod);
  const featuredSelectionCount = featuredSelection
    ? classics.filter(
        (classic) =>
          classicPeriodKey(periodOf(classic)) ===
          classicPeriodKey(featuredSelection),
      ).length
    : 0;

  const list = useAdminList(
    classics,
    (classic) =>
      `${classicPeriodLabel(periodOf(classic))} ${classic.rank}위 ${classic.title ?? ""} ${classic.author ?? ""} ${classic.video_id}`,
    (classic, filter) =>
      filter === "전체" || classicPeriodKey(periodOf(classic)) === filter,
    () => setSelectedIds(new Set()),
  );
  const selectedPeriod = parseClassicPeriodKey(list.filter);

  // 필터로 고른 기간의 곡이 전부 사라지면 전체 기간으로 되돌린다.
  // 그러지 않으면 필터 버튼에 없는 기간이 선택된 채 빈 목록만 남는다.
  const listFilter = list.filter;
  const setListFilter = list.setFilter;
  useEffect(() => {
    if (
      listFilter !== "전체" &&
      !periods.some((period) => classicPeriodKey(period) === listFilter)
    ) {
      setListFilter("전체");
    }
    // setListFilter는 렌더마다 새로 만들어져 의존성에서 제외한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listFilter, periods]);

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((classic) => selectedIds.has(classic.id));
  const isSomeSelected =
    list.pageRows.some((classic) => selectedIds.has(classic.id)) &&
    !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((classic) =>
        checked ? next.add(classic.id) : next.delete(classic.id),
      );
      return next;
    });
  };
  const handleSelectOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openModal = (classic?: VocaClassic) => {
    setCurrentClassic(classic ?? null);
    setFormData(
      classic
        ? {
            year: String(classic.year),
            half: String(classic.half),
            rank: String(classic.rank),
            videoId: classic.video_id,
          }
        : {
            year: String(selectedPeriod?.year ?? currentYear),
            half: String(selectedPeriod?.half ?? 1),
            rank: "1",
            videoId: "",
          },
    );
    setFormError(null);
    setIsModalOpen(true);
  };
  useAutoOpenCreate(() => openModal());

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentClassic(null);
    setFormError(null);
  };

  // 수정 폼에서 같은 기간의 이미 있는 순위를 고르면 그 곡과 순위가 바뀐다.
  const swapTarget =
    currentClassic &&
    Number(formData.year) === currentClassic.year &&
    Number(formData.half) === currentClassic.half &&
    Number(formData.rank) !== currentClassic.rank
      ? classics.find(
          (classic) =>
            classic.id !== currentClassic.id &&
            classic.year === currentClassic.year &&
            classic.half === currentClassic.half &&
            classic.rank === Number(formData.rank),
        ) ?? null
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const payload = {
      year: Number(formData.year),
      half: Number(formData.half),
      rank: Number(formData.rank),
      videoId: normalizeYouTubeVideoId(formData.videoId) ?? formData.videoId,
    };
    const videoDuplicate = classics.find(
      (classic) =>
        classic.year === payload.year &&
        classic.half === payload.half &&
        classic.id !== currentClassic?.id &&
        classic.video_id === payload.videoId,
    );
    if (videoDuplicate) {
      setFormError(`이미 이 기간에 등록된 영상입니다: ${classicLabel(videoDuplicate)}`);
      return;
    }
    const rankDuplicate = classics.find(
      (classic) =>
        classic.year === payload.year &&
        classic.half === payload.half &&
        classic.id !== currentClassic?.id &&
        classic.rank === payload.rank,
    );
    // 같은 기간 수정에서 순위만 겹치면 서버가 두 곡 순위를 서로 바꾼다.
    if (rankDuplicate && !swapTarget) {
      setFormError(
        `이미 ${payload.rank}위에 등록된 곡이 있습니다: ${classicLabel(rankDuplicate)}`,
      );
      return;
    }
    setLoading(true);
    setFormError(null);
    try {
      const response = await fetch(
        currentClassic ? `/api/classics/${currentClassic.id}` : "/api/classics",
        {
          method: currentClassic ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        setFormError(await adminErrorMessage(response, "저장에 실패했습니다."));
        return;
      }
      const saved = (await response.json()) as Partial<VocaClassic> & {
        swappedWith?: VocaClassic | null;
      };
      const merged: VocaClassic = {
        id: saved.id ?? currentClassic?.id ?? 0,
        year: saved.year ?? payload.year,
        half: saved.half ?? payload.half,
        rank: saved.rank ?? payload.rank,
        video_id: saved.video_id ?? payload.videoId,
        is_featured: saved.is_featured ?? currentClassic?.is_featured ?? false,
        title: saved.title ?? currentClassic?.title ?? null,
        author: saved.author ?? currentClassic?.author ?? null,
      };
      const swapped = saved.swappedWith ?? null;
      setClassics((prev) =>
        sortClassics([
          ...prev.filter(
            (classic) =>
              classic.id !== merged.id && classic.id !== swapped?.id,
          ),
          merged,
          ...(swapped ? [swapped] : []),
        ]),
      );
      closeModal();
      adminToast.success(
        swapped
          ? `${merged.rank}위 ${adminToastTarget(merged.title, "시즌 랭킹 곡")}과(와) ${swapped.rank}위 ${adminToastTarget(swapped.title, "시즌 랭킹 곡")}의 순위를 서로 바꿨습니다.`
          : `${adminToastTarget(merged.title, "시즌 랭킹 곡")}을(를) ${currentClassic ? "수정" : "등록"}했습니다.`,
      );
      router.refresh();
    } catch {
      setFormError("저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  const handleSetFeatured = async () => {
    if (
      !featuredSelection ||
      !featuredSelectionHasSongs ||
      featuredSelectionIsCurrent ||
      featuredLoading
    )
      return;
    const targetPeriod = featuredSelection;
    setFeaturedLoading(true);
    try {
      const response = await fetch("/api/classics/featured", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetPeriod),
      });
      if (!response.ok) {
        adminToast.error(
          await adminErrorMessage(response, "메인 노출 기간 지정에 실패했습니다."),
        );
        return;
      }
      setClassics((prev) =>
        prev.map((classic) => ({
          ...classic,
          is_featured:
            classicPeriodKey(periodOf(classic)) ===
            classicPeriodKey(targetPeriod),
        })),
      );
      adminToast.success(
        `${classicPeriodLabel(targetPeriod)} 시즌 랭킹을 메인에 노출합니다.`,
      );
      router.refresh();
    } catch {
      adminToast.error("메인 노출 기간 지정에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setFeaturedLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteLoading) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/classics", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setClassics((prev) => prev.filter((classic) => !removed.has(classic.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        removed.forEach((id) => next.delete(id));
        return next;
      });
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "시즌 랭킹 곡")}을(를) 삭제했습니다. 휴지통에서 복구할 수 있습니다.`,
      );
      router.refresh();
    } catch {
      setDeleteError("삭제에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setDeleteLoading(false);
    }
  };


  // 일괄 등록: 한 줄에 링크 하나, 순서대로 시작 순위부터 부여한다.
  const bulkLines = useMemo(() => {
    const year = Number(bulkForm.year);
    const half = Number(bulkForm.half);
    const startRank = Number(bulkForm.startRank) || 1;
    const periodRows = classics.filter(
      (classic) => classic.year === year && classic.half === half,
    );
    const seen = new Set<string>();
    return bulkForm.text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const rank = startRank + index;
        const videoId = normalizeYouTubeVideoId(line);
        let error: string | null = null;
        if (!videoId) error = "올바른 유튜브 링크가 아닙니다";
        else if (seen.has(videoId)) error = "목록 안에서 중복된 영상입니다";
        else if (rank > 50) error = "50위를 넘습니다";
        else if (periodRows.some((row) => row.video_id === videoId))
          error = "이미 이 기간에 등록된 영상입니다";
        else if (periodRows.some((row) => row.rank === rank))
          error = `${rank}위에 이미 등록된 곡이 있습니다`;
        if (videoId) seen.add(videoId);
        return { line, rank, videoId, error };
      });
  }, [bulkForm, classics]);
  const bulkErrorCount = bulkLines.filter((line) => line.error).length;
  const bulkVideoIds = bulkLines
    .map((line) => line.videoId)
    .filter((id): id is string => id !== null);
  const bulkVideoIdsKey = bulkVideoIds.join(",");

  useEffect(() => {
    if (!bulkOpen || !bulkVideoIdsKey) return;
    const missing = bulkVideoIdsKey
      .split(",")
      .filter((id) => !(id in bulkMetas));
    if (missing.length === 0) return;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/classics/meta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoIds: missing.slice(0, 50) }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          metas: Array<{
            videoId: string;
            title: string | null;
            author: string | null;
          } | null>;
        };
        setBulkMetas((prev) => {
          const next = { ...prev };
          for (const meta of data.metas) {
            if (meta) next[meta.videoId] = { title: meta.title, author: meta.author };
          }
          // 조회 실패한 ID도 표시해 재요청을 반복하지 않는다.
          for (const id of missing) {
            if (!(id in next)) next[id] = { title: null, author: null };
          }
          return next;
        });
      } catch {
        // 제목 조회 실패 시 미리보기에 ID를 표시한다.
      }
    }, 500);
    return () => clearTimeout(timer);
    // bulkMetas는 missing 계산에만 쓰고, 변경으로 다시 돌지 않게 제외한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkOpen, bulkVideoIdsKey]);

  const openBulk = () => {
    const period = selectedPeriod ?? featuredSelection;
    const year = period?.year ?? currentYear;
    const half = period?.half ?? 1;
    const ranks = classics
      .filter((classic) => classic.year === year && classic.half === half)
      .map((classic) => classic.rank);
    const nextRank = ranks.length > 0 ? Math.min(Math.max(...ranks) + 1, 50) : 1;
    setBulkForm({ year: String(year), half: String(half), startRank: String(nextRank), text: "" });
    setBulkError(null);
    setBulkOpen(true);
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bulkLoading || bulkLines.length === 0 || bulkErrorCount > 0) return;
    setBulkLoading(true);
    setBulkError(null);
    try {
      const response = await fetch("/api/classics/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: Number(bulkForm.year),
          half: Number(bulkForm.half),
          startRank: Number(bulkForm.startRank),
          videoIds: bulkVideoIds,
        }),
      });
      if (!response.ok) {
        setBulkError(await adminErrorMessage(response, "일괄 등록에 실패했습니다."));
        return;
      }
      const data = (await response.json()) as { items: VocaClassic[] };
      setClassics((prev) => {
        const ids = new Set(data.items.map((item) => item.id));
        return sortClassics([
          ...prev.filter((classic) => !ids.has(classic.id)),
          ...data.items,
        ]);
      });
      setBulkOpen(false);
      adminToast.success(
        `${classicPeriodLabel({ year: Number(bulkForm.year), half: Number(bulkForm.half) as 1 | 2 })} 시즌 랭킹 ${data.items.length}곡을 일괄 등록했습니다.`,
      );
      router.refresh();
    } catch {
      setBulkError("일괄 등록에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setBulkLoading(false);
    }
  };

  const thumb = (classic: VocaClassic, className: string) => (
    <div className={`relative overflow-hidden rounded-lg border-[1.5px] border-[var(--line)] bg-black ${className}`}>
      <Image
        unoptimized
        src={`https://img.youtube.com/vi/${classic.video_id}/mqdefault.jpg`}
        alt=""
        fill
        sizes="96px"
        onLoad={(e) => handleYouTubeThumbLoad(e, classic.video_id)}
        className="object-cover"
      />
    </div>
  );

  return (
    <div>
      <AdminPageHead
        title="시즌 랭킹"
        description="연도·상하반기별로 직접 등록하는 시즌 랭킹입니다."
        addLabel="곡 등록"
        onAdd={() => openModal()}
      >
        <button type="button" onClick={openBulk} className="admin-btn">
          일괄 등록
        </button>
      </AdminPageHead>
      {featuredSelection && (
        <section
          aria-label="메인 노출 선택"
          className="mb-3.5 rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-4"
        >
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-[var(--ink)]">
            <span className="h-2 w-2 flex-none rounded-full bg-miku-400" aria-hidden />
            메인 노출 선택
          </h2>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            메인 시즌 랭킹에는 지정한 기간의 앞 8곡이 표시됩니다.
            {!featuredPeriod && " 지정된 기간이 없으면 최신 기간이 표시됩니다."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {featuredPeriod && (
              <span className="rounded-full bg-[var(--mint-chip)] px-3 py-1.5 text-xs font-bold text-[var(--accent)]">
                노출 중 · {classicPeriodLabel(featuredPeriod)}
              </span>
            )}
            <select
              aria-label="메인 노출 연도"
              value={featuredSelection.year}
              onChange={(e) =>
                setFeaturedPick({
                  year: Number(e.target.value),
                  half: featuredSelection.half,
                })
              }
              className="admin-input !h-10 w-auto !rounded-full font-bold"
            >
              {featuredYears.map((year) => (
                <option key={year} value={year}>
                  {year}년
                </option>
              ))}
            </select>
            <div
              role="group"
              aria-label="메인 노출 상하반기"
              className="flex rounded-full border-[1.5px] border-[var(--line)] p-[3px]"
            >
              {([1, 2] as const).map((half) => (
                <button
                  key={half}
                  type="button"
                  aria-pressed={featuredSelection.half === half}
                  onClick={() =>
                    setFeaturedPick({ year: featuredSelection.year, half })
                  }
                  className={`min-h-8 rounded-full px-3.5 text-[13px] font-bold transition-colors ${
                    featuredSelection.half === half
                      ? "bg-[var(--ink)] text-[var(--bg)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {half === 1 ? "상반기" : "하반기"}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSetFeatured}
              disabled={
                featuredLoading ||
                featuredSelectionIsCurrent ||
                !featuredSelectionHasSongs
              }
              className="admin-btn admin-btn-primary !rounded-full"
            >
              {featuredLoading
                ? "지정 중..."
                : featuredSelectionIsCurrent
                  ? "노출 중"
                  : `${classicPeriodLabel(featuredSelection)} 노출하기`}
            </button>
            {!featuredSelectionHasSongs && (
              <span className="text-[13px] text-[var(--muted)]">
                {classicPeriodLabel(featuredSelection)}에 등록된 곡이 없어
                지정할 수 없습니다.
              </span>
            )}
            {featuredSelectionCount > 0 && featuredSelectionCount < 8 && (
              <span className="rounded-full bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                등록 곡이 {featuredSelectionCount}곡이라 메인에는{" "}
                {featuredSelectionCount}곡만 표시됩니다.
              </span>
            )}
          </div>
        </section>
      )}
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="기간·순위·곡 제목·채널 검색"
        filters={[
          { value: "전체", label: "전체 기간" },
          ...periods.map((period) => ({
            value: classicPeriodKey(period),
            label: classicPeriodLabel(period),
          })),
        ]}
        filter={list.filter}
        onFilterChange={list.setFilter}
        total={list.filtered.length}
        selectedCount={selectedIds.size}
        onDeleteSelected={() => {
          setDeleteError(null);
          setDeleteTarget({
            ids: Array.from(selectedIds),
            name: `선택한 ${selectedIds.size}개 항목`,
          });
        }}
      />
      <AdminPanel>
        {list.pageRows.length === 0 ? (
          <AdminEmpty message="등록된 시즌 랭킹 곡이 없습니다" searching={list.isFiltered} />
        ) : (
          <>
            <table className="admin-table min-w-[640px] table-fixed">
              <colgroup>
                <col className="w-12" />
                <col className="w-[148px]" />
                <col className="w-32" />
                <col />
                <col className="w-[144px]" />
              </colgroup>
              <thead>
                <tr>
                  <th>
                    <AdminSelectAllCheckbox
                      checked={isAllSelected}
                      indeterminate={isSomeSelected}
                      onChange={handleSelectAll}
                      ariaLabel="현재 페이지 전체 선택"
                      className={checkboxClass}
                    />
                  </th>
                  <th>기간 · 순위</th>
                  <th>썸네일</th>
                  <th>곡 제목</th>
                  <th className="text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                {list.pageRows.map((classic) => (
                  <tr key={classic.id} data-selected={selectedIds.has(classic.id) || undefined}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(classic.id)}
                        onChange={() => handleSelectOne(classic.id)}
                        aria-label={`${classicLabel(classic)} 선택`}
                        className={checkboxClass}
                        style={{ accentColor: "var(--accent)" }}
                      />
                    </td>
                    <td>
                      <span className="block whitespace-nowrap font-medium">
                        {classicPeriodLabel(periodOf(classic))}
                      </span>
                      <span className="mt-1 flex flex-nowrap items-center gap-1.5 whitespace-nowrap text-xs text-[var(--muted)]">
                        {classic.rank}위
                        {classic.is_featured && <AdminBadge>메인 노출</AdminBadge>}
                      </span>
                    </td>
                    <td>{thumb(classic, "h-14 w-24")}</td>
                    <td>
                      <a
                        href={`https://www.youtube.com/watch?v=${classic.video_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block min-w-0"
                      >
                        <span className="line-clamp-2 font-medium leading-snug [overflow-wrap:anywhere] transition-colors group-hover:text-[var(--accent)] group-hover:underline">
                          {classicLabel(classic)}
                          <ExternalLink className="ml-1 inline h-3.5 w-3.5 opacity-70" aria-hidden />
                        </span>
                        <span className="mt-1 block truncate text-xs text-[var(--muted)]">
                          {[classic.author, classic.video_id].filter(Boolean).join(" · ")}
                        </span>
                      </a>
                    </td>
                    <td>
                      <AdminRowActions
                        itemName={classicLabel(classic)}
                        onEdit={() => openModal(classic)}
                        onDelete={() => {
                          setDeleteError(null);
                          setDeleteTarget({ ids: [classic.id], name: classicLabel(classic) });
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <AdminMobileList
              selectAll={{
                checked: isAllSelected,
                indeterminate: isSomeSelected,
                onChange: handleSelectAll,
                label: "현재 페이지 전체 선택",
              }}
              items={list.pageRows.map((classic) => ({
                key: classic.id,
                media: thumb(classic, "h-[42px] w-[72px] flex-none"),
                title: classicLabel(classic),
                itemName: classicLabel(classic),
                meta: (
                  <span className="min-w-0 truncate">
                    {classicPeriodLabel(periodOf(classic))} · {classic.rank}위
                    {classic.is_featured ? " · 메인 노출" : ""}
                  </span>
                ),
                meta2: (
                  <span className="min-w-0 truncate">
                    {classic.author || classic.video_id}
                  </span>
                ),
                checked: selectedIds.has(classic.id),
                onCheck: () => handleSelectOne(classic.id),
                checkLabel: `${classicLabel(classic)} 선택`,
                onEdit: () => openModal(classic),
                editLabel: "수정",
                onDelete: () => {
                  setDeleteError(null);
                  setDeleteTarget({ ids: [classic.id], name: classicLabel(classic) });
                },
                deleteLabel: "삭제",
                details: [
                  { label: "기간", value: classicPeriodLabel(periodOf(classic)) },
                  { label: "순위", value: `${classic.rank}위` },
                  ...(classic.is_featured
                    ? [{ label: "메인 노출", value: "지정 기간" }]
                    : []),
                  ...(classic.author ? [{ label: "채널", value: classic.author }] : []),
                  {
                    label: "유튜브 ID",
                    value: (
                      <a
                        href={`https://www.youtube.com/watch?v=${classic.video_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all font-mono text-[var(--accent)] underline"
                      >
                        {classic.video_id}
                      </a>
                    ),
                  },
                ],
              }))}
            />
          </>
        )}
      </AdminPanel>
      <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <AdminFormModal
        open={isModalOpen}
        title={currentClassic ? "시즌 랭킹 곡 수정" : "시즌 랭킹 곡 등록"}
        onClose={closeModal}
      >
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-3 gap-3">
            <AdminField label="연도">
              <input
                type="number"
                min={2007}
                max={2100}
                value={formData.year}
                onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                className="admin-input"
                required
              />
            </AdminField>
            <AdminField label="기간">
              <select
                value={formData.half}
                onChange={(e) => setFormData({ ...formData, half: e.target.value })}
                className="admin-input"
              >
                <option value="1">상반기</option>
                <option value="2">하반기</option>
              </select>
            </AdminField>
            <AdminField label="순위" hint="1~50">
              <input
                type="number"
                min={1}
                max={50}
                value={formData.rank}
                onChange={(e) => setFormData({ ...formData, rank: e.target.value })}
                className="admin-input"
                required
              />
            </AdminField>
          </div>
          <AdminField label="유튜브 영상 ID" hint="링크를 붙여넣으면 ID만 추출됩니다">
            <input
              type="text"
              value={formData.videoId}
              onChange={(e) => setFormData({ ...formData, videoId: e.target.value })}
              onPaste={(e) => {
                const extracted = normalizeYouTubeVideoId(e.clipboardData.getData("text"));
                if (extracted) {
                  e.preventDefault();
                  setFormData({ ...formData, videoId: extracted });
                }
              }}
              onBlur={() => {
                const extracted = normalizeYouTubeVideoId(formData.videoId);
                if (extracted && extracted !== formData.videoId) {
                  setFormData({ ...formData, videoId: extracted });
                }
              }}
              className="admin-input"
              placeholder="예: dQw4w9WgXcQ 또는 유튜브 링크 붙여넣기"
              required
            />
            {formData.videoId && (
              <div className="mt-3 aspect-video w-full overflow-hidden rounded-[11px] border-[1.5px] border-[var(--line)] bg-black">
                <Image
                  unoptimized
                  src={`https://img.youtube.com/vi/${formData.videoId}/mqdefault.jpg`}
                  alt="미리보기"
                  onLoad={(e) => handleYouTubeThumbLoad(e, formData.videoId)}
                  width={320}
                  height={180}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          </AdminField>
          {swapTarget && (
            <p className="mt-3 rounded-[10px] bg-[var(--mint-chip)] px-3.5 py-2.5 text-sm font-medium text-[var(--ink)]">
              {swapTarget.rank}위 곡({classicLabel(swapTarget)})과 순위가 서로
              바뀝니다. 그 곡은 {currentClassic?.rank}위가 됩니다.
            </p>
          )}
          <AdminError error={formError} />
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={closeModal} className="admin-btn">
              취소
            </button>
            <button type="submit" disabled={loading} className="admin-btn admin-btn-primary">
              {loading ? "저장 중..." : "저장"}
            </button>
          </div>
        </form>
      </AdminFormModal>


      <AdminFormModal
        open={bulkOpen}
        title="시즌 랭킹 일괄 등록"
        description="유튜브 링크를 한 줄에 하나씩 붙여넣으면 순서대로 순위가 매겨집니다. 문제가 있는 줄이 있으면 전체가 등록되지 않습니다."
        onClose={() => setBulkOpen(false)}
        wide
      >
        <form onSubmit={handleBulkSubmit}>
          <div className="grid grid-cols-3 gap-3">
            <AdminField label="연도">
              <input
                type="number"
                min={2007}
                max={2100}
                value={bulkForm.year}
                onChange={(e) => setBulkForm({ ...bulkForm, year: e.target.value })}
                className="admin-input"
                required
              />
            </AdminField>
            <AdminField label="기간">
              <select
                value={bulkForm.half}
                onChange={(e) => setBulkForm({ ...bulkForm, half: e.target.value })}
                className="admin-input"
              >
                <option value="1">상반기</option>
                <option value="2">하반기</option>
              </select>
            </AdminField>
            <AdminField label="시작 순위" hint="1~50">
              <input
                type="number"
                min={1}
                max={50}
                value={bulkForm.startRank}
                onChange={(e) => setBulkForm({ ...bulkForm, startRank: e.target.value })}
                className="admin-input"
                required
              />
            </AdminField>
          </div>
          <AdminField label="유튜브 링크" hint="한 줄에 하나씩, 빈 줄은 무시됩니다">
            <textarea
              value={bulkForm.text}
              onChange={(e) => setBulkForm({ ...bulkForm, text: e.target.value })}
              className="admin-input"
              rows={8}
              placeholder={"https://www.youtube.com/watch?v=...\nhttps://youtu.be/..."}
            />
          </AdminField>
          {bulkLines.length > 0 && (
            <div className="mt-3">
              <p className="text-sm font-bold text-[var(--ink)]">
                미리보기 {bulkLines.length}곡
                {bulkErrorCount > 0 && (
                  <span className="ml-2 font-medium text-[var(--danger-ink)]">
                    문제 있는 줄 {bulkErrorCount}개 — 고쳐야 등록할 수 있습니다
                  </span>
                )}
              </p>
              <ul className="mt-2 max-h-72 divide-y divide-[var(--line)] overflow-y-auto rounded-[11px] border-[1.5px] border-[var(--line)]">
                {bulkLines.map((line, index) => {
                  const meta = line.videoId ? bulkMetas[line.videoId] : undefined;
                  return (
                    <li
                      key={`${index}-${line.line}`}
                      className="flex items-center gap-3 px-3 py-2"
                    >
                      <span className="w-10 flex-none text-sm font-extrabold text-[var(--ink)]">
                        {line.rank}위
                      </span>
                      {line.videoId ? (
                        <span className="relative h-9 w-16 flex-none overflow-hidden rounded-md border-[1.5px] border-[var(--line)] bg-black">
                          <Image
                            unoptimized
                            src={`https://img.youtube.com/vi/${line.videoId}/mqdefault.jpg`}
                            alt=""
                            fill
                            sizes="64px"
                            onLoad={(e) => handleYouTubeThumbLoad(e, line.videoId as string)}
                            className="object-cover"
                          />
                        </span>
                      ) : (
                        <span className="h-9 w-16 flex-none rounded-md border-[1.5px] border-dashed border-[var(--line)]" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--ink)]">
                          {meta?.title ?? line.videoId ?? line.line}
                        </span>
                        {meta?.author && (
                          <span className="block truncate text-xs text-[var(--muted)]">
                            {meta.author}
                          </span>
                        )}
                        {line.error && (
                          <span className="block text-xs font-medium text-[var(--danger-ink)]">
                            {line.error}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <AdminError error={bulkError} />
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => setBulkOpen(false)} className="admin-btn">
              취소
            </button>
            <button
              type="submit"
              disabled={bulkLoading || bulkLines.length === 0 || bulkErrorCount > 0}
              className="admin-btn admin-btn-primary"
            >
              {bulkLoading
                ? "등록 중..."
                : bulkLines.length > 0
                  ? `${bulkLines.length}곡 등록`
                  : "등록"}
            </button>
          </div>
        </form>
      </AdminFormModal>

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="시즌 랭킹 곡 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 시즌 랭킹에서 제외되며, 휴지통으로 이동해 관리자가 복구할 수 있습니다."
        loading={deleteLoading}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
