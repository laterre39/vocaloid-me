"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Save } from "lucide-react";
import { AdminOrderList } from "@/components/admin/AdminOrderMode";
import { normalizeYouTubePlaylistId } from "@/lib/validation";
import { FaSpotify, FaYoutube } from "react-icons/fa";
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
  AdminSwitch,
  AdminToggleField,
  AdminToolbar,
  adminErrorMessage,
  useAdminList,
  useAutoOpenCreate,
} from "@/components/admin/AdminUI";
import { adminToast, adminToastTarget } from "@/components/admin/AdminToast";

interface VocaPlaylist {
  id: number;
  playlist_id: string;
  platform: string;
  name: string;
  description: string | null;
  creator: string | null;
  is_slider: boolean;
  is_official: boolean;
  order: number;
}

const checkboxClass = "h-6 w-6 cursor-pointer";
const MAX_SLIDERS = 3;

function PlaylistRow({
  playlist,
  position,
  selected,
  toggling,
  onSelect,
  onToggleSlider,
  onEdit,
  onDelete,
}: {
  playlist: VocaPlaylist;
  position: number | null;
  selected: boolean;
  toggling: boolean;
  onSelect: (id: number) => void;
  onToggleSlider: (playlist: VocaPlaylist) => void;
  onEdit: (playlist: VocaPlaylist) => void;
  onDelete: (playlist: VocaPlaylist) => void;
}) {
  return (
    <tr data-selected={selected || undefined}>
      <td>
        <input
            type="checkbox"
          checked={selected}
          onChange={() => onSelect(playlist.id)}
          aria-label={`${playlist.name} 선택`}
          className={checkboxClass}
          style={{ accentColor: "var(--accent)" }}
        />
      </td>
      <td>
        {playlist.platform === "youtube" ? (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <FaYoutube className="text-lg text-red-500" aria-hidden />
            YouTube
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <FaSpotify className="text-lg text-green-500" aria-hidden />
            Spotify
          </span>
        )}
      </td>
      <td>
        <AdminBadge tone={playlist.is_official ? "mint" : "neutral"}>
          {playlist.is_official ? "공식" : "비공식"}
        </AdminBadge>
      </td>
      <td>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{playlist.name}</span>
          </span>
          <span className="break-all font-mono text-xs text-[var(--muted)]">
            {playlist.playlist_id}
          </span>
        </div>
      </td>
      <td>{playlist.creator || "-"}</td>
      <td className="font-mono">{position ?? "-"}</td>
      <td>
        <AdminSwitch
          checked={playlist.is_slider}
          onChange={() => onToggleSlider(playlist)}
          label={`${playlist.name} 추천 노출`}
          disabled={toggling}
        />
      </td>
      <td>
        <AdminRowActions
          itemName={playlist.name}
          onEdit={() => onEdit(playlist)}
          onDelete={() => onDelete(playlist)}
        />
      </td>
    </tr>
  );
}

export default function PlaylistManagementClient({
  initialPlaylists,
}: {
  initialPlaylists: VocaPlaylist[];
}) {
  const router = useRouter();
  const [playlists, setPlaylists] = useState(initialPlaylists);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPlaylist, setCurrentPlaylist] = useState<VocaPlaylist | null>(
    null,
  );
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [orderTab, setOrderTab] = useState(true);
  const [orderDrafts, setOrderDrafts] = useState<{
    official: number[];
    unofficial: number[];
  }>({ official: [], unofficial: [] });
  const [confirmingOrderClose, setConfirmingOrderClose] = useState(false);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [formData, setFormData] = useState({
    playlistId: "",
    platform: "youtube",
    name: "",
    description: "",
    creator: "",
    isSlider: false,
    isOfficial: true,
  });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    ids: number[];
    name: string;
  } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const prevInitialPlaylistsRef = useRef(initialPlaylists);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (prevInitialPlaylistsRef.current !== initialPlaylists) {
      setPlaylists(initialPlaylists);
      prevInitialPlaylistsRef.current = initialPlaylists;
    }
  }, [initialPlaylists]);

  const list = useAdminList(
    playlists,
    (playlist) =>
      `${playlist.name} ${playlist.playlist_id} ${playlist.creator ?? ""} ${playlist.description ?? ""} ${playlist.is_official ? "공식" : "비공식"}`,
    (playlist, filter) => {
      if (filter === "공식 추천") return playlist.is_slider && playlist.is_official;
      if (filter === "비공식 추천") return playlist.is_slider && !playlist.is_official;
      if (filter === "공식") return playlist.is_official;
      if (filter === "비공식") return !playlist.is_official;
      return true;
    },
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((playlist) => selectedIds.has(playlist.id));

  // 순서 조정은 추천 노출 항목만 대상으로 한다. 전체 목록은 등록 최신순이다.
  const featuredPlaylists = useMemo(
    () =>
      playlists
        .filter((p) => p.is_slider)
        .sort((a, b) => a.order - b.order || b.id - a.id),
    [playlists],
  );
  const featuredByOfficial = useMemo(
    () => ({
      official: featuredPlaylists.filter((p) => p.is_official),
      unofficial: featuredPlaylists.filter((p) => !p.is_official),
    }),
    [featuredPlaylists],
  );
  const orderChanged = {
    official: orderDrafts.official.some(
      (id, index) => id !== featuredByOfficial.official[index]?.id,
    ),
    unofficial: orderDrafts.unofficial.some(
      (id, index) => id !== featuredByOfficial.unofficial[index]?.id,
    ),
  };
  const hasOrderChanges = orderChanged.official || orderChanged.unofficial;

  const featuredPositionById = useMemo(() => {
    const positions = new Map<number, number>();
    for (const isOfficial of [true, false]) {
      featuredPlaylists
        .filter((p) => p.is_official === isOfficial)
        .forEach((p, index) => positions.set(p.id, index + 1));
    }
    return positions;
  }, [featuredPlaylists]);

  const sliderCountByOfficial = useMemo(
    () => ({
      official: playlists.filter(
        (p) => p.is_slider && p.platform === "youtube" && p.is_official,
      ).length,
      unofficial: playlists.filter(
        (p) => p.is_slider && p.platform === "youtube" && !p.is_official,
      ).length,
    }),
    [playlists],
  );

  const isSomeSelected =
    list.pageRows.some((playlist) => selectedIds.has(playlist.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((playlist) =>
        checked ? next.add(playlist.id) : next.delete(playlist.id),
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

  const openModal = (playlist?: VocaPlaylist) => {
    setCurrentPlaylist(playlist ?? null);
    setFormData(
      playlist
        ? {
            playlistId: playlist.playlist_id,
            platform: playlist.platform,
            name: playlist.name,
            description: playlist.description ?? "",
            creator: playlist.creator ?? "",
            isSlider: playlist.is_slider,
            isOfficial: playlist.is_official,
          }
        : {
            playlistId: "",
            platform: "youtube",
            name: "",
            description: "",
            creator: "",
            isSlider: false,
            isOfficial: true,
          },
    );
    setFormError(null);
    setIsModalOpen(true);
  };
  useAutoOpenCreate(() => openModal());

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentPlaylist(null);
    setFormData({
      playlistId: "",
      platform: "youtube",
      name: "",
      description: "",
      creator: "",
      isSlider: false,
      isOfficial: true,
    });
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (formData.isSlider && formData.platform === "youtube") {
      const alreadyCounted =
        currentPlaylist?.is_slider &&
        currentPlaylist.platform === "youtube" &&
        currentPlaylist.is_official === formData.isOfficial;
      const categoryCount = formData.isOfficial
        ? sliderCountByOfficial.official
        : sliderCountByOfficial.unofficial;
      if (!alreadyCounted && categoryCount >= MAX_SLIDERS) {
        setFormError(
          `${formData.isOfficial ? "공식" : "비공식"} 추천 플레이리스트는 최대 ${MAX_SLIDERS}개까지만 지정할 수 있습니다. 같은 구분의 다른 항목 추천 노출을 끈 후 다시 시도해 주세요.`,
        );
        return;
      }
    }

    // 전체 링크를 붙여넣은 경우에도 ID만 저장되게 제출 전에 정규화한다.
    const payload =
      formData.platform === "youtube"
        ? {
            ...formData,
            playlistId:
              normalizeYouTubePlaylistId(formData.playlistId) ??
              formData.playlistId,
          }
        : formData;
    setLoading(true);
    setFormError(null);
    try {
      const response = await fetch(
        currentPlaylist
          ? `/api/playlists/${currentPlaylist.id}`
          : "/api/playlists",
        {
          method: currentPlaylist ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        setFormError(
          await adminErrorMessage(response, "저장에 실패했습니다."),
        );
        return;
      }
      const saved = (await response.json()) as VocaPlaylist;
      setPlaylists((prev) =>
        currentPlaylist
          ? prev.map((playlist) =>
              playlist.id === saved.id ? saved : playlist,
            )
          : [saved, ...prev],
      );
      closeModal();
      adminToast.success(
        `${adminToastTarget(saved.name, "플레이리스트")}을(를) ${currentPlaylist ? "수정" : "등록"}했습니다.`,
      );
      router.refresh();
    } catch {
      setFormError("저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  const toggleSlider = async (playlist: VocaPlaylist) => {
    if (togglingId !== null) return;
    if (
      !playlist.is_slider &&
      playlist.platform === "youtube" &&
      (playlist.is_official
        ? sliderCountByOfficial.official
        : sliderCountByOfficial.unofficial) >= MAX_SLIDERS
    ) {
      adminToast.error(
        `${playlist.is_official ? "공식" : "비공식"} 추천 플레이리스트는 최대 ${MAX_SLIDERS}개까지만 지정할 수 있습니다. 같은 구분의 다른 항목 추천 노출을 끈 후 다시 시도해 주세요.`,
      );
      return;
    }
    setTogglingId(playlist.id);
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlist.id ? { ...p, is_slider: !p.is_slider } : p,
      ),
    );
    try {
      const response = await fetch(`/api/playlists/${playlist.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playlistId: playlist.playlist_id,
          platform: playlist.platform,
          name: playlist.name,
          description: playlist.description ?? "",
          creator: playlist.creator ?? "",
          isSlider: !playlist.is_slider,
          isOfficial: playlist.is_official,
        }),
      });
      if (!response.ok) {
        setPlaylists((prev) =>
          prev.map((p) => (p.id === playlist.id ? playlist : p)),
        );
        adminToast.error(
          `${adminToastTarget(playlist.name, "플레이리스트")} 추천 노출 변경에 실패했습니다.`,
        );
        return;
      }
      adminToast.success(
        `${adminToastTarget(playlist.name, "플레이리스트")} 추천 노출을 ${playlist.is_slider ? "껐" : "켰"}습니다.`,
      );
      router.refresh();
    } catch {
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlist.id ? playlist : p)),
      );
      adminToast.error(
        `${adminToastTarget(playlist.name, "플레이리스트")} 추천 노출 변경에 실패했습니다. 네트워크 상태를 확인해 주세요.`,
      );
    } finally {
      setTogglingId(null);
    }
  };

  const requestDelete = (target: { ids: number[]; name: string }) => {
    setDeleteError(null);
    setDeleteTarget(target);
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteLoading) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/playlists", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(
          await adminErrorMessage(response, "삭제에 실패했습니다."),
        );
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setPlaylists((prev) => prev.filter((p) => !removed.has(p.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        removed.forEach((id) => next.delete(id));
        return next;
      });
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "플레이리스트")}을(를) 삭제했습니다. 복구 관리에서 복구할 수 있습니다.`,
      );
      router.refresh();
    } catch {
      setDeleteError("삭제에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const openOrderModal = () => {
    setOrderDrafts({
      official: featuredByOfficial.official.map((playlist) => playlist.id),
      unofficial: featuredByOfficial.unofficial.map((playlist) => playlist.id),
    });
    setOrderTab(
      featuredByOfficial.official.length === 0 &&
        featuredByOfficial.unofficial.length > 0
        ? false
        : true,
    );
    setOrderError(null);
    setConfirmingOrderClose(false);
    setIsOrderModalOpen(true);
  };

  const closeOrderModal = () => {
    setConfirmingOrderClose(false);
    setOrderError(null);
    setIsOrderModalOpen(false);
  };

  const requestCloseOrderModal = () => {
    if (orderSaving) return;
    if (hasOrderChanges) {
      setConfirmingOrderClose(true);
    } else {
      closeOrderModal();
    }
  };

  const handleSaveOrder = async () => {
    if (orderSaving || !hasOrderChanges) return;
    const categories = [
      { isOfficial: true, label: "공식", changed: orderChanged.official, orderedIds: orderDrafts.official },
      { isOfficial: false, label: "비공식", changed: orderChanged.unofficial, orderedIds: orderDrafts.unofficial },
    ].filter((category) => category.changed);
    setOrderSaving(true);
    setOrderError(null);
    try {
      for (const category of categories) {
        const response = await fetch("/api/playlists", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isOfficial: category.isOfficial,
            items: category.orderedIds.map((id, index) => ({ id, order: index })),
          }),
        });
        if (!response.ok) {
          setOrderError(
            await adminErrorMessage(response, "순서 저장에 실패했습니다."),
          );
          return;
        }
        // 서버와 같은 규칙으로 로컬 순서도 맞춘다.
        // 공식 추천은 0번대, 비공식 추천은 100번대를 써서 구분별 순서를
        // 따로 유지하면서 메인에서는 공식 추천이 먼저 표시된다.
        setPlaylists((prev) => {
          const otherIds = prev
            .filter(
              (playlist) =>
                playlist.is_slider &&
                playlist.is_official !== category.isOfficial,
            )
            .sort((a, b) => a.order - b.order || b.id - a.id)
            .map((playlist) => playlist.id);
          const orderById = new Map<number, number>();
          category.orderedIds.forEach((id, index) =>
            orderById.set(id, (category.isOfficial ? 0 : 100) + index),
          );
          otherIds.forEach((id, index) =>
            orderById.set(id, (category.isOfficial ? 100 : 0) + index),
          );
          return prev.map((playlist) =>
            orderById.has(playlist.id)
              ? { ...playlist, order: orderById.get(playlist.id) as number }
              : playlist,
          );
        });
      }
      closeOrderModal();
      adminToast.success(
        categories.length === 2
          ? "공식·비공식 추천 플레이리스트 순서를 저장했습니다."
          : `${categories[0].label} 추천 플레이리스트 순서를 저장했습니다.`,
      );
      router.refresh();
    } catch {
      setOrderError("순서 저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setOrderSaving(false);
    }
  };

  if (!mounted) return null;

  return (
    <div>
      <AdminPageHead
        title="플레이리스트"
        description="유튜브 플레이리스트만 공개 표시됩니다. 공식·비공식 탭마다 추천 플리와 목록이 따로 표시되며, 추천 노출과 순서는 구분별로 따로 관리합니다. 추천은 구분별 최대 3개까지 지정할 수 있고, 메인은 공식 추천을 먼저 표시합니다."
        addLabel="플레이리스트 등록"
        onAdd={() => openModal()}
      >
        <button
          type="button"
          onClick={openOrderModal}
          disabled={
            featuredByOfficial.official.length < 2 &&
            featuredByOfficial.unofficial.length < 2
          }
          className="admin-btn"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          추천 순서 조정
        </button>
      </AdminPageHead>
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="제목·제작자·설명·플레이리스트 ID 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "공식", label: "공식" },
          { value: "비공식", label: "비공식" },
          { value: "공식 추천", label: "공식 추천" },
          { value: "비공식 추천", label: "비공식 추천" },
        ]}
        filter={list.filter}
        onFilterChange={list.setFilter}
        total={list.filtered.length}
        selectedCount={selectedIds.size}
        onDeleteSelected={() =>
          requestDelete({
            ids: Array.from(selectedIds),
            name: `선택한 ${selectedIds.size}개 항목`,
          })
        }
      />
      <div>
        <AdminPanel>
          {list.pageRows.length === 0 ? (
            <AdminEmpty message="등록된 플레이리스트가 없습니다" searching={list.isFiltered} />
          ) : (
            <>
            <table className="admin-table min-w-[900px]">
                <thead>
                  <tr>
                    <th className="w-12">
                      <AdminSelectAllCheckbox
                        checked={isAllSelected}
                        indeterminate={isSomeSelected}
                        onChange={handleSelectAll}
                        className={checkboxClass}
                      />
                    </th>
                    <th className="w-32">플랫폼</th>
                    <th className="w-24">구분</th>
                    <th>플레이리스트</th>
                    <th className="w-32">제작자</th>
                    <th className="w-24">추천 순서</th>
                    <th className="w-28">추천 노출</th>
                    <th className="w-32 text-right">관리</th>
                  </tr>
                </thead>
                <tbody>
                    {list.pageRows.map((playlist) => (
                      <PlaylistRow
                        key={playlist.id}
                        playlist={playlist}
                        position={
                          featuredPositionById.get(playlist.id) ?? null
                        }
                        selected={selectedIds.has(playlist.id)}
                        toggling={togglingId === playlist.id}
                        onSelect={handleSelectOne}
                        onToggleSlider={toggleSlider}
                        onEdit={openModal}
                        onDelete={(p) =>
                          requestDelete({ ids: [p.id], name: p.name })
                        }
                      />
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
              items={list.pageRows.map((playlist) => ({
                key: playlist.id,
                title: playlist.name,
                itemName: playlist.name,
                meta: (
                  <>
                    <AdminBadge
                      tone={playlist.platform === "youtube" ? "mint" : "neutral"}
                    >
                      {playlist.platform === "youtube" ? "YouTube" : "Spotify"}
                    </AdminBadge>
                    <AdminBadge tone={playlist.is_official ? "mint" : "neutral"}>
                      {playlist.is_official ? "공식" : "비공식"}
                    </AdminBadge>
                    <span className="min-w-0 truncate">
                      {playlist.creator || "제작자 없음"}
                    </span>
                  </>
                ),
                meta2: (
                  <span className="min-w-0 truncate">
                    {playlist.description ||
                      (playlist.is_slider
                        ? `추천 순서 ${featuredPositionById.get(playlist.id)} · 추천 노출`
                        : "추천 미노출")}
                  </span>
                ),
                checked: selectedIds.has(playlist.id),
                onCheck: () => handleSelectOne(playlist.id),
                checkLabel: `${playlist.name} 선택`,
                toggle: (
                  <AdminSwitch
                    checked={playlist.is_slider}
                    onChange={() => toggleSlider(playlist)}
                    label={`${playlist.name} 추천 노출`}
                    disabled={togglingId === playlist.id}
                  />
                ),
                onEdit: () => openModal(playlist),
                onDelete: () =>
                  requestDelete({ ids: [playlist.id], name: playlist.name }),
                details: [
                  {
                    label: "플랫폼",
                    value:
                      playlist.platform === "youtube" ? "YouTube" : "Spotify",
                  },
                  {
                    label: "플레이리스트 ID",
                    value: (
                      <span className="break-all font-mono text-xs">
                        {playlist.playlist_id}
                      </span>
                    ),
                  },
                  {
                    label: "구분",
                    value: playlist.is_official ? "공식" : "비공식",
                  },
                  { label: "제작자", value: playlist.creator || "-" },
                  { label: "설명", value: playlist.description || "-" },
                  {
                    label: "추천 순서",
                    value: featuredPositionById.get(playlist.id) ?? "-",
                  },
                  {
                    label: "추천 노출",
                    value: playlist.is_slider ? "노출" : "미노출",
                  },
                ],
              }))}
            />
            </>
          )}
        </AdminPanel>
      </div>
      <AdminPager
        page={list.page}
        totalPages={list.totalPages}
        onPageChange={list.setPage}
      />

      <AdminFormModal
        open={isOrderModalOpen}
        title="추천 플레이리스트 순서 조정"
        description="공식·비공식 추천 노출 플레이리스트를 탭별로 드래그해 순서를 바꿉니다. 메인은 공식 추천을 먼저 표시하고 부족하면 비공식 추천으로 채웁니다."
        onClose={requestCloseOrderModal}
        wide
      >
        <div
          role="tablist"
          aria-label="추천 플레이리스트 구분"
          className="mb-4 grid grid-cols-2 gap-1 rounded-full border-[1.5px] border-[var(--line)] bg-[var(--panel-soft)] p-1"
        >
          {[
            { isOfficial: true, label: "공식" },
            { isOfficial: false, label: "비공식" },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={orderTab === tab.isOfficial}
              onClick={() => setOrderTab(tab.isOfficial)}
              className={`rounded-full px-4 py-2.5 text-sm font-bold transition-colors ${
                orderTab === tab.isOfficial
                  ? "bg-miku-400 text-white"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {tab.label}
              {(tab.isOfficial ? orderChanged.official : orderChanged.unofficial) && (
                <span className="ml-1.5 text-xs font-semibold">· 변경됨</span>
              )}
            </button>
          ))}
        </div>
        <AdminOrderList
          items={(orderTab
            ? featuredByOfficial.official
            : featuredByOfficial.unofficial
          ).map((playlist) => ({
            id: playlist.id,
            title: playlist.name,
            subtitle: [
              playlist.creator,
              playlist.platform === "youtube" ? "YouTube" : "Spotify",
            ]
              .filter(Boolean)
              .join(" · "),
            badge: `${orderTab ? "공식" : "비공식"} · 추천 노출`,
          }))}
          orderedIds={orderTab ? orderDrafts.official : orderDrafts.unofficial}
          onChange={(orderedIds) =>
            setOrderDrafts((prev) =>
              orderTab
                ? { ...prev, official: orderedIds }
                : { ...prev, unofficial: orderedIds },
            )
          }
        />
        <AdminError error={orderError} />
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={requestCloseOrderModal}
            disabled={orderSaving}
            className="admin-btn"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSaveOrder}
            disabled={orderSaving || !hasOrderChanges}
            className="admin-btn admin-btn-primary"
          >
            <Save className="h-4 w-4" aria-hidden />
            {orderSaving ? "저장 중..." : "순서 저장"}
          </button>
        </div>
      </AdminFormModal>

      <AdminConfirmModal
        open={confirmingOrderClose}
        title="변경한 순서를 버리시겠습니까?"
        description="저장하지 않은 순서 변경이 사라지고 원래 순서로 돌아갑니다."
        confirmLabel="버리고 나가기"
        loadingLabel="나가는 중..."
        confirmTone="primary"
        onCancel={() => setConfirmingOrderClose(false)}
        onConfirm={closeOrderModal}
      />

      <AdminFormModal
        open={isModalOpen}
        title={currentPlaylist ? "플레이리스트 수정" : "플레이리스트 등록"}
        onClose={closeModal}
      >
        <form onSubmit={handleSubmit}>
          <AdminField label="플랫폼">
            <label
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-[11px] border-[1.5px] p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-miku-400 has-[:focus-visible]:ring-offset-2 ${
                formData.platform === "youtube"
                  ? "border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--ink)]"
                  : "border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <input
                type="radio"
                name="platform"
                value="youtube"
                checked={formData.platform === "youtube"}
                onChange={(e) =>
                  setFormData({ ...formData, platform: e.target.value })
                }
                className="sr-only"
              />
              <FaYoutube className="text-xl" aria-hidden />
              <span className="text-sm font-semibold">YouTube</span>
            </label>
            {formData.platform !== "youtube" && (
              <p className="mt-2 text-xs leading-relaxed text-amber-700 dark:text-amber-400">
                스포티파이 항목은 정책상 곡 조회가 막혀 공개 페이지에
                표시되지 않습니다. 추천 노출을 켜도 공개 효과가 없습니다. 값을
                유지한 채 수정할 수 있고, YouTube를 선택하면 전환됩니다.
              </p>
            )}
          </AdminField>

          <AdminField
            label="구분"
            hint="공식은 에디터 픽, 비공식은 리스너 추천 탭에 표시됩니다"
          >
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: true, label: "공식" },
                { value: false, label: "비공식" },
              ].map((option) => (
                <label
                  key={option.label}
                  className={`flex cursor-pointer items-center justify-center rounded-[11px] border-[1.5px] p-3 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-miku-400 has-[:focus-visible]:ring-offset-2 ${
                    formData.isOfficial === option.value
                      ? "border-miku-400 bg-miku-400/10 text-[var(--ink)]"
                      : "border-[var(--line)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="isOfficial"
                    checked={formData.isOfficial === option.value}
                    onChange={() =>
                      setFormData({ ...formData, isOfficial: option.value })
                    }
                    className="sr-only"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </AdminField>

          <AdminField label="플레이리스트 ID" hint="유튜브 링크를 붙여넣으면 ID만 추출됩니다">
            <input
              type="text"
              value={formData.playlistId}
              onChange={(e) =>
                setFormData({ ...formData, playlistId: e.target.value })
              }
              onPaste={(e) => {
                if (formData.platform !== "youtube") return;
                const extracted = normalizeYouTubePlaylistId(
                  e.clipboardData.getData("text"),
                );
                if (extracted) {
                  e.preventDefault();
                  setFormData({ ...formData, playlistId: extracted });
                }
              }}
              onBlur={() => {
                if (formData.platform !== "youtube") return;
                const extracted = normalizeYouTubePlaylistId(
                  formData.playlistId,
                );
                if (extracted && extracted !== formData.playlistId) {
                  setFormData({ ...formData, playlistId: extracted });
                }
              }}
              className="admin-input"
              placeholder="예: PL4DYOoQTb3ib... 또는 유튜브 링크 붙여넣기"
              required
            />
          </AdminField>

          <AdminField label="제목">
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="admin-input"
              placeholder="플레이리스트 제목"
              required
            />
          </AdminField>

          <AdminField label="제작자" hint="(선택) 공개 화면에 Curated by로 표시">
            <input
              type="text"
              value={formData.creator}
              onChange={(e) =>
                setFormData({ ...formData, creator: e.target.value })
              }
              className="admin-input"
              placeholder="제작자 이름"
            />
          </AdminField>

          <AdminField label="설명" hint="(선택) 공개 화면에 Curator's Note로 표시">
            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="admin-input"
              rows={3}
              placeholder="플레이리스트 설명"
            />
          </AdminField>

          <AdminToggleField
            label="추천 플레이리스트에 노출"
            hint={`선택한 구분 탭 상단에 해당 구분 추천 순서순 앞 3개 표시 · 구분별 유튜브 항목 최대 ${MAX_SLIDERS}개 지정 · 메인은 공식 추천 우선`}
            checked={formData.isSlider}
            onChange={(next) => setFormData({ ...formData, isSlider: next })}
          />

          <AdminError error={formError} />
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={closeModal} className="admin-btn">
              취소
            </button>
            <button
              type="submit"
              disabled={loading}
              className="admin-btn admin-btn-primary"
            >
              {loading ? "저장 중..." : "저장"}
            </button>
          </div>
        </form>
      </AdminFormModal>

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="플레이리스트 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 플레이리스트 목록에서 사라지며, 복구 관리로 이동해 관리자가 복구할 수 있습니다."
        loading={deleteLoading}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
