"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, ChevronDown, ChevronUp, ImageUp, Plus, Search, Trash2 } from "lucide-react";
import { AdminOrderMode } from "@/components/admin/AdminOrderMode";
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
import { albumLinkCategoryLabel } from "@/lib/albumLinks";

export interface AlbumRow {
  id: number;
  vocadb_id: number | null;
  comment: string | null;
  is_featured: boolean;
  order: number;
  // 어드민 수정본 (마이그레이션 전에는 없을 수 있다)
  title?: string | null;
  artist?: string | null;
  release_year?: number | null;
  release_date?: string | null;
  cover_url?: string | null;
  tracks?: Array<{
    name: string;
    artistString: string;
    lengthSeconds: number | null;
  }> | null;
  purchase_links?: Array<{ description: string; url: string }> | null;
  disc_type?: string | null;
  genres?: string | null;
  vocalists?: string | null;
  producers?: string | null;
  // 순서 조정 화면 표시용 메타데이터 (VocaDB 조회 실패 시 없음)
  name?: string;
  artistString?: string;
  coverUrl?: string | null;
}

interface AlbumDetail {
  vocadbId: number;
  name: string;
  artistString: string;
  coverUrl: string | null;
  releaseYear: number | null;
  releaseDate: string | null;
  discType: string;
  genres: string[];
  vocalists: string[];
  producers: string[];
  tracks: Array<{
    name: string;
    artistString: string;
    lengthSeconds: number | null;
  }>;
  purchaseLinks: Array<{ description: string; url: string; category: string }>;
}

interface SearchResult {
  vocadbId: number;
  name: string;
  artistString: string;
  discType: string;
  releaseYear: number | null;
  coverUrl: string | null;
}

const checkboxClass = "h-6 w-6 cursor-pointer";

const albumLabel = (
  album: Pick<AlbumRow, "name" | "title" | "vocadb_id">,
) =>
  album.name?.trim() ||
  album.title?.trim() ||
  (album.vocadb_id != null ? `VocaDB #${album.vocadb_id}` : "제목 없는 앨범");

/**
 * 스크롤 가능한 선택 목록.
 * 오버레이 스크롤바 환경(아이패드·맥)에서는 기본 스크롤바가 스크롤할 때만
 * 나타나 더 있는지 알 수 없어, 내용이 넘칠 때만 track/thumb를 직접 그려
 * 항상 보이게 한다. 넘치지 않으면 스크롤바도 없다.
 * 기본 스크롤바는 .admin-scroll-list에서 숨겨 이중 표시를 막는다.
 */
function ScrollableList({
  children,
  maxHeightClass = "max-h-64",
  className = "",
}: {
  children: ReactNode;
  maxHeightClass?: string;
  className?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  // thumb 높이·위치 (%). null이면 스크롤이 필요 없는 상태.
  const [thumb, setThumb] = useState<{ height: number; top: number } | null>(
    null,
  );

  const updateThumb = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const { scrollHeight, clientHeight, scrollTop } = el;
    if (scrollHeight <= clientHeight + 1) {
      setThumb(null);
      return;
    }
    const height = Math.max((clientHeight / scrollHeight) * 100, 12);
    const top =
      ((100 - height) * scrollTop) / (scrollHeight - clientHeight);
    setThumb((prev) =>
      prev &&
      Math.abs(prev.height - height) < 0.1 &&
      Math.abs(prev.top - top) < 0.1
        ? prev
        : { height, top },
    );
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    updateThumb();
    const resizeObserver = new ResizeObserver(updateThumb);
    resizeObserver.observe(el);
    // 항목이 늘거나 줄면 넘침 여부가 바뀌므로 내용 변화도 감시한다.
    const mutationObserver = new MutationObserver(updateThumb);
    mutationObserver.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.addEventListener("resize", updateThumb);
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", updateThumb);
    };
  }, [updateThumb]);

  // thumb 드래그와 track 클릭 이동.
  const onTrackPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = listRef.current;
    const track = trackRef.current;
    if (!el || !track || !thumb) return;
    event.preventDefault();
    const trackRect = track.getBoundingClientRect();
    const thumbHeightPx = (thumb.height / 100) * trackRect.height;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const scrollToPointer = (clientY: number) => {
      const ratio =
        (clientY - trackRect.top - thumbHeightPx / 2) /
        Math.max(trackRect.height - thumbHeightPx, 1);
      el.scrollTop = Math.min(Math.max(ratio, 0), 1) * maxScroll;
    };
    // thumb를 직접 잡은 경우엔 튀지 않게 잡은 지점 기준 오프셋으로 드래그한다.
    const thumbTopPx = trackRect.top + (thumb.top / 100) * trackRect.height;
    const grabOffset = event.clientY - thumbTopPx;
    const draggingThumb =
      grabOffset >= 0 && grabOffset <= thumbHeightPx;
    if (!draggingThumb) scrollToPointer(event.clientY);
    const onMove = (moveEvent: PointerEvent) => {
      if (draggingThumb) {
        const ratio =
          (moveEvent.clientY - grabOffset - trackRect.top) /
          Math.max(trackRect.height - thumbHeightPx, 1);
        el.scrollTop = Math.min(Math.max(ratio, 0), 1) * maxScroll;
      } else {
        scrollToPointer(moveEvent.clientY);
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div className={`relative ${className}`}>
      <ul
        ref={listRef}
        onScroll={updateThumb}
        className={`${maxHeightClass} admin-scroll-list divide-y divide-[var(--line)] overflow-y-auto overscroll-contain rounded-[11px] border-[1.5px] border-[var(--line)] ${
          thumb ? "pr-3" : ""
        }`}
      >
        {children}
      </ul>
      {thumb && (
        <div
          ref={trackRef}
          aria-hidden
          onPointerDown={onTrackPointerDown}
          className="absolute top-1.5 right-[3px] bottom-1.5 w-1.5 cursor-pointer touch-none rounded-full bg-[var(--hover-surface)]"
        >
          <div
            className="absolute w-full rounded-full bg-[color-mix(in_srgb,var(--muted)_45%,transparent)] hover:bg-[color-mix(in_srgb,var(--muted)_65%,transparent)]"
            style={{ height: `${thumb.height}%`, top: `${thumb.top}%` }}
          />
        </div>
      )}
    </div>
  );
}

const linkDomain = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export default function AlbumManagementClient({
  initialAlbums,
}: {
  initialAlbums: AlbumRow[];
}) {
  const router = useRouter();
  const [albums, setAlbums] = useState(initialAlbums);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<AlbumRow | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  // 검색 실패와 결과 없음을 구분해 표시한다 (감사 18).
  const [searchState, setSearchState] = useState<
    "idle" | "empty" | "error"
  >("idle");
  const [form, setForm] = useState({
    vocadbId: "",
    label: "",
    comment: "",
    isFeatured: false,
    order: "",
    title: "",
    artist: "",
    releaseYear: "",
    releaseDate: "",
    coverUrl: "",
    discType: "",
    genres: "",
    vocalists: "",
    producers: "",
  });
  const [allTracks, setAllTracks] = useState<AlbumDetail["tracks"]>([]);
  const [selectedTracks, setSelectedTracks] = useState<Set<number>>(new Set());
  const [customTracks, setCustomTracks] = useState<
    Array<{ name: string; length: string }>
  >([]);
  const [allLinks, setAllLinks] = useState<AlbumDetail["purchaseLinks"]>([]);
  const [selectedLinks, setSelectedLinks] = useState<Set<number>>(new Set());
  const [customLinks, setCustomLinks] = useState<
    Array<{ description: string; url: string }>
  >([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const handleCoverUpload = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      adminToast.error("이미지는 10MB 이하만 업로드할 수 있습니다.");
      return;
    }
    setCoverUploading(true);
    try {
      const body = new FormData();
      body.append("purpose", "album-cover");
      body.append("file", file);
      const res = await fetch("/api/uploads/image", {
        method: "POST",
        body,
      });
      if (!res.ok) {
        adminToast.error(
          await adminErrorMessage(res, "이미지 업로드에 실패했습니다."),
        );
        return;
      }
      const data = (await res.json()) as { url?: string };
      if (!data.url) {
        adminToast.error("이미지 업로드에 실패했습니다.");
        return;
      }
      setForm((f) => ({ ...f, coverUrl: data.url as string }));
      adminToast.success("표지 이미지를 업로드했습니다.");
    } catch {
      adminToast.error("이미지 업로드에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setCoverUploading(false);
    }
  };
  // 등록 방식: VocaDB 검색 또는 직접 입력(VocaDB에 없는 앨범).
  const [mode, setMode] = useState<"vocadb" | "manual">("vocadb");
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    ids: number[];
    name: string;
  } | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [orderMode, setOrderMode] = useState(false);
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const list = useAdminList(
    albums,
    (album) => `${album.name ?? ""} ${album.title ?? ""} ${album.artistString ?? ""} ${album.artist ?? ""} ${album.vocadb_id != null ? `#${album.vocadb_id} ${album.vocadb_id}` : "직접 등록"} ${album.comment ?? ""}`,
    (album, filter) => {
      if (filter === "추천 노출") return album.is_featured;
      if (filter === "미노출") return !album.is_featured;
      return true;
    },
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((album) => selectedIds.has(album.id));

  const isSomeSelected =
    list.pageRows.some((album) => selectedIds.has(album.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((album) =>
        checked ? next.add(album.id) : next.delete(album.id),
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

  const refresh = async () => {
    const res = await fetch("/api/albums");
    if (res.ok) {
      const rows = (await res.json()) as AlbumRow[];
      setAlbums((prev) => {
        const metaById = new Map(prev.map((album) => [album.id, album]));
        return rows.map((row) => ({ ...metaById.get(row.id), ...row }));
      });
    }
    router.refresh();
  };

  const formatTrackLength = (seconds: number | null) =>
    seconds === null
      ? ""
      : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  // "3:24" 또는 초 단위 숫자 입력을 초로 바꾼다. 빈 값은 null, 형식 오류는 -1.
  const parseTrackLength = (value: string): number | null => {
    const text = value.trim();
    if (!text) return null;
    const match = /^(\d+):([0-5]?\d)$/.exec(text);
    if (match) return Number(match[1]) * 60 + Number(match[2]);
    const hourMatch = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(text);
    if (hourMatch) {
      return (
        Number(hourMatch[1]) * 3600 +
        Number(hourMatch[2]) * 60 +
        Number(hourMatch[3])
      );
    }
    if (/^\d+$/.test(text)) return Number(text);
    return -1;
  };

  /**
   * VocaDB 상세를 불러와 폼을 채운다.
   * overwrite=false면 비어 있는 칸만 채우고(수정본 유지),
   * true면 전부 덮어쓴다(다시 불러오기).
   */
  const loadDetail = async (
    vocadbId: number,
    overwrite: boolean,
    storedTracks?: AlbumDetail["tracks"] | null,
    storedLinks?: Array<{ description: string; url: string }> | null,
  ) => {
    setDetailLoading(true);
    // 불러오지 못하면 저장된 트랙·링크를 직접 추가 행으로 옮겨 보존한다.
    const preserveStored = () => {
      if (overwrite) return;
      if (storedTracks) {
        setCustomTracks(
          storedTracks.map((track) => ({
            name: track.name,
            length: formatTrackLength(track.lengthSeconds),
          })),
        );
      }
      if (storedLinks) {
        setAllLinks([]);
        setSelectedLinks(new Set());
        setCustomLinks(storedLinks.map((link) => ({ ...link })));
      }
    };
    try {
      const res = await fetch(`/api/albums/detail?vocadbId=${vocadbId}`);
      if (!res.ok) {
        preserveStored();
        setError("VocaDB에서 앨범 정보를 불러오지 못했습니다. 직접 입력해 주세요.");
        return;
      }
      const detail = (await res.json()) as AlbumDetail;
      setAllTracks(detail.tracks);
      if (!overwrite && storedTracks) {
        // 저장된 트랙 중 VocaDB 목록에 있는 곡은 체크로, 없는 곡은 직접 추가 행으로.
        const remaining = [...storedTracks];
        const selected = new Set<number>();
        detail.tracks.forEach((track, index) => {
          const found = remaining.findIndex((item) => item.name === track.name);
          if (found >= 0) {
            selected.add(index);
            remaining.splice(found, 1);
          }
        });
        setSelectedTracks(selected);
        setCustomTracks(
          remaining.map((track) => ({
            name: track.name,
            length: formatTrackLength(track.lengthSeconds),
          })),
        );
      } else {
        setSelectedTracks(
          new Set(detail.tracks.slice(0, 3).map((_, index) => index)),
        );
        if (overwrite) setCustomTracks([]);
      }
      setForm((f) => ({
        ...f,
        label: `${detail.name} — ${detail.artistString}`,
        title: overwrite || !f.title ? detail.name : f.title,
        artist: overwrite || !f.artist ? detail.artistString : f.artist,
        releaseYear:
          overwrite || !f.releaseYear
            ? detail.releaseYear
              ? String(detail.releaseYear)
              : ""
            : f.releaseYear,
        releaseDate:
          overwrite || !f.releaseDate ? (detail.releaseDate ?? "") : f.releaseDate,
        coverUrl:
          overwrite || !f.coverUrl ? (detail.coverUrl ?? "") : f.coverUrl,
        discType: overwrite || !f.discType ? detail.discType : f.discType,
        genres:
          overwrite || !f.genres ? detail.genres.join(", ") : f.genres,
        vocalists:
          overwrite || !f.vocalists
            ? detail.vocalists.join(", ")
            : f.vocalists,
        producers:
          overwrite || !f.producers
            ? detail.producers.join(", ")
            : f.producers,
      }));
      setAllLinks(detail.purchaseLinks);
      if (!overwrite && storedLinks) {
        // 저장된 링크 중 VocaDB 목록에 있는 것은 체크로, 없는 것은 직접 추가 행으로.
        const remaining = [...storedLinks];
        const selected = new Set<number>();
        detail.purchaseLinks.forEach((link, index) => {
          const found = remaining.findIndex((item) => item.url === link.url);
          if (found >= 0) {
            selected.add(index);
            remaining.splice(found, 1);
          }
        });
        setSelectedLinks(selected);
        setCustomLinks(remaining.map((link) => ({ ...link })));
      } else {
        // 상업(구매·스트리밍) 링크만 기본 체크하고 공식 등은 직접 고르게 한다.
        setSelectedLinks(
          new Set(
            detail.purchaseLinks
              .map((link, index) => ({ link, index }))
              .filter(({ link }) => link.category === "Commercial")
              .slice(0, 10)
              .map(({ index }) => index),
          ),
        );
        if (overwrite) setCustomLinks([]);
      }
    } catch {
      preserveStored();
      setError("VocaDB에서 앨범 정보를 불러오지 못했습니다. 직접 입력해 주세요.");
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setMode("vocadb");
    setForm({
      vocadbId: "",
      label: "",
      comment: "",
      isFeatured: false,
      order: "",
      title: "",
      artist: "",
      releaseYear: "",
      releaseDate: "",
      coverUrl: "",
      discType: "",
      genres: "",
      vocalists: "",
      producers: "",
    });
    setAllTracks([]);
    setSelectedTracks(new Set());
    setCustomTracks([]);
    setAllLinks([]);
    setSelectedLinks(new Set());
    setCustomLinks([]);
    setResults([]);
    setQuery("");
    setError(null);
    setIsModalOpen(true);
  };

  useAutoOpenCreate(openCreate);

  const openEdit = (album: AlbumRow) => {
    setEditing(album);
    const manual = album.vocadb_id == null;
    setMode(manual ? "manual" : "vocadb");
    setForm({
      vocadbId: manual ? "" : String(album.vocadb_id),
      label: manual
        ? "직접 등록 앨범"
        : album.name
          ? `${album.name}${album.artistString ? ` — ${album.artistString}` : ""}`
          : `VocaDB #${album.vocadb_id}`,
      comment: album.comment ?? "",
      isFeatured: album.is_featured,
      order: String(album.order),
      title: album.title ?? album.name ?? "",
      artist: album.artist ?? album.artistString ?? "",
      releaseYear: album.release_year ? String(album.release_year) : "",
      releaseDate: album.release_date
        ? String(album.release_date).slice(0, 10)
        : "",
      coverUrl: album.cover_url ?? album.coverUrl ?? "",
      discType: album.disc_type ?? "",
      genres: album.genres ?? "",
      vocalists: album.vocalists ?? "",
      producers: album.producers ?? "",
    });
    setAllTracks([]);
    setSelectedTracks(new Set());
    setCustomTracks([]);
    setAllLinks([]);
    setSelectedLinks(new Set());
    setCustomLinks((album.purchase_links ?? []).map((link) => ({ ...link })));
    if (manual) {
      // 직접 등록 앨범은 저장된 트랙을 직접 추가 행으로 옮긴다.
      setCustomTracks(
        (album.tracks ?? []).map((track) => ({
          name: track.name,
          length: formatTrackLength(track.lengthSeconds),
        })),
      );
    } else if (album.vocadb_id != null) {
      void loadDetail(
        album.vocadb_id,
        false,
        album.tracks ?? null,
        album.purchase_links ?? null,
      );
    }
    setResults([]);
    setQuery("");
    setError(null);
    setIsModalOpen(true);
  };

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchState("idle");
    try {
      const res = await fetch(
        `/api/albums/search?q=${encodeURIComponent(query.trim())}`,
      );
      if (!res.ok) {
        setResults([]);
        setSearchState("error");
        return;
      }
      const data = (await res.json()) as SearchResult[];
      setResults(data);
      setSearchState(data.length === 0 ? "empty" : "idle");
    } catch {
      setResults([]);
      setSearchState("error");
    } finally {
      setSearching(false);
    }
  };

  const save = async () => {
    const vocadbId = mode === "manual" ? null : Number(form.vocadbId);
    if (
      vocadbId !== null &&
      (!Number.isInteger(vocadbId) || vocadbId <= 0)
    ) {
      setError("앨범을 검색해 선택하거나 VocaDB ID를 입력해 주세요.");
      return;
    }
    if (mode === "manual" && !form.title.trim()) {
      setError("직접 등록 앨범은 제목을 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const filledCustomLinks = customLinks.filter(
        (link) => link.description.trim() || link.url.trim(),
      );
      if (
        filledCustomLinks.some(
          (link) => !link.description.trim() || !link.url.trim(),
        )
      ) {
        setError("직접 추가한 링크는 이름과 URL을 모두 입력해 주세요.");
        return;
      }
      if (selectedLinks.size + filledCustomLinks.length > 10) {
        setError("구매·스트리밍 링크는 최대 10개까지 선택할 수 있습니다.");
        return;
      }
      const filledCustomTracks = customTracks.filter(
        (track) => track.name.trim() || track.length.trim(),
      );
      if (filledCustomTracks.some((track) => !track.name.trim())) {
        setError("직접 추가한 트랙은 제목을 입력해 주세요.");
        return;
      }
      const parsedCustomTracks = filledCustomTracks.map((track) => ({
        name: track.name.trim(),
        artistString: "",
        lengthSeconds: parseTrackLength(track.length),
      }));
      const badLengthIndex = parsedCustomTracks.findIndex(
        (track) => track.lengthSeconds === -1,
      );
      if (badLengthIndex >= 0) {
        setError(
          `직접 추가한 트랙 ${badLengthIndex + 1}번 길이는 3:24 같은 형식으로 입력해 주세요.`,
        );
        return;
      }
      const body = {
        vocadbId,
        comment: form.comment,
        isFeatured: form.isFeatured,
        order: form.order === "" ? undefined : Number(form.order),
        title: form.title,
        artist: form.artist,
        releaseYear: form.releaseYear === "" ? null : Number(form.releaseYear),
        releaseDate: form.releaseDate || null,
        coverUrl: form.coverUrl,
        discType: form.discType,
        genres: form.genres,
        vocalists: form.vocalists,
        producers: form.producers,
        tracks: [
          ...allTracks.filter((_, index) => selectedTracks.has(index)),
          ...parsedCustomTracks,
        ],
        purchaseLinks: [
          ...allLinks
            .filter((_, index) => selectedLinks.has(index))
            .map(({ description, url }) => ({ description, url })),
          ...filledCustomLinks,
        ],
      };
      const res = editing
        ? await fetch(`/api/albums/${editing.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...body, order: body.order ?? editing.order }),
          })
        : await fetch("/api/albums", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        setError(await adminErrorMessage(res, "저장에 실패했습니다."));
        return;
      }
      const saved = (await res.json()) as AlbumRow;
      setAlbums((prev) =>
        (editing
          ? prev.map((album) =>
              album.id === saved.id ? { ...album, ...saved } : album,
            )
          : [...prev, saved]
        ).sort((a, b) => a.order - b.order || b.id - a.id),
      );
      setIsModalOpen(false);
      adminToast.success(
        `${adminToastTarget(form.title || editing?.name, "앨범")}을(를) ${editing ? "수정" : "등록"}했습니다.`,
      );
      await refresh();
    } catch {
      setError("저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteLoading) return;
    setDeleteLoading(true);
    setDeleteError(null);
    // 앨범은 일괄 삭제 API가 없어 단건 삭제를 항목별로 호출한다.
    const results = await Promise.all(
      deleteTarget.ids.map(async (id) => {
        try {
          const res = await fetch(`/api/albums/${id}`, { method: "DELETE" });
          return {
            id,
            ok: res.ok,
            message: res.ok
              ? null
              : await adminErrorMessage(res, "삭제에 실패했습니다."),
          };
        } catch {
          return {
            id,
            ok: false,
            message: "삭제에 실패했습니다. 네트워크 상태를 확인해 주세요.",
          };
        }
      }),
    );
    const removed = new Set(results.filter((r) => r.ok).map((r) => r.id));
    if (removed.size > 0) {
      setAlbums((prev) => prev.filter((album) => !removed.has(album.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        removed.forEach((id) => next.delete(id));
        return next;
      });
      router.refresh();
    }
    const failed = results.filter((r) => !r.ok);
    if (failed.length > 0) {
      setDeleteError(
        `${failed.length}개 항목 삭제에 실패했습니다. (${failed[0].message})`,
      );
      setDeleteTarget((prev) =>
        prev ? { ...prev, ids: failed.map((r) => r.id) } : prev,
      );
    } else {
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "앨범")}을(를) 삭제했습니다. 복구 관리에서 복구할 수 있습니다.`,
      );
    }
    setDeleteLoading(false);
  };

  const toggleFeatured = async (album: AlbumRow) => {
    if (togglingId !== null) return;
    setTogglingId(album.id);
    // 낙관적 반영 후 실패하면 되돌린다.
    setAlbums((prev) =>
      prev.map((a) =>
        a.id === album.id ? { ...a, is_featured: !a.is_featured } : a,
      ),
    );
    try {
      const res = await fetch(`/api/albums/${album.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vocadbId: album.vocadb_id,
          comment: album.comment ?? "",
          isFeatured: !album.is_featured,
          order: album.order,
        }),
      });
      if (!res.ok) {
        setAlbums((prev) =>
          prev.map((a) => (a.id === album.id ? album : a)),
        );
        adminToast.error(
          `${adminToastTarget(album.name, "앨범")} 추천 노출 변경에 실패했습니다.`,
        );
        return;
      }
      adminToast.success(
        `${adminToastTarget(album.name, "앨범")} 추천 노출을 ${album.is_featured ? "껐" : "켰"}습니다.`,
      );
      router.refresh();
    } catch {
      setAlbums((prev) => prev.map((a) => (a.id === album.id ? album : a)));
      adminToast.error(
        `${adminToastTarget(album.name, "앨범")} 추천 노출 변경에 실패했습니다. 네트워크 상태를 확인해 주세요.`,
      );
    } finally {
      setTogglingId(null);
    }
  };

  const featuredAlbums = albums.filter((album) => album.is_featured);

  const handleSaveOrder = async (orderedIds: number[]) => {
    if (orderSaving) return;
    setOrderSaving(true);
    setOrderError(null);
    try {
      const res = await fetch("/api/albums", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: orderedIds.map((id, index) => ({ id, order: index })),
        }),
      });
      if (!res.ok) {
        setOrderError(
          await adminErrorMessage(res, "순서 저장에 실패했습니다."),
        );
        return;
      }
      const orderById = new Map(orderedIds.map((id, index) => [id, index]));
      setAlbums((prev) =>
        prev
          .map((album) =>
            orderById.has(album.id)
              ? { ...album, order: orderById.get(album.id) as number }
              : album,
          )
          .sort((a, b) => a.order - b.order || b.id - a.id),
      );
      setOrderMode(false);
      adminToast.success("추천 앨범 순서를 저장했습니다.");
      router.refresh();
    } catch {
      setOrderError("순서 저장에 실패했습니다. 네트워크 상태를 확인해 주세요.");
    } finally {
      setOrderSaving(false);
    }
  };

  if (orderMode) {
    return (
      <AdminOrderMode
        title="추천 앨범 순서 조정"
        description="추천 노출 앨범만 드래그로 순서를 바꿉니다. 메인 앞 4장과 앨범 페이지 쇼케이스 앞 5장의 순서가 됩니다. 전체 앨범 목록은 등록순으로 표시됩니다."
        items={featuredAlbums.map((album) => ({
          id: album.id,
          title: albumLabel(album),
          subtitle:
          album.artistString ||
          album.artist ||
          (album.vocadb_id != null ? `#${album.vocadb_id}` : "직접 등록"),
          badge: "추천",
          thumbnailUrl: album.coverUrl,
        }))}
        saving={orderSaving}
        error={orderError}
        onCancel={() => {
          setOrderError(null);
          setOrderMode(false);
        }}
        onSave={handleSaveOrder}
      />
    );
  }

  return (
    <div>
      <AdminPageHead
        title="앨범"
        description="VocaDB 앨범 또는 직접 입력한 앨범과 추천 코멘트를 등록합니다. 추천 지정 앨범 중 순서 기준 앞 4장이 메인에, 앞 5장이 앨범 페이지 쇼케이스에 표시됩니다."
        addLabel="앨범 등록"
        onAdd={openCreate}
      >
        <button
          type="button"
          data-admin-order-trigger
          onClick={() => setOrderMode(true)}
          disabled={featuredAlbums.length < 2}
          className="admin-btn"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          추천 순서 조정
        </button>
      </AdminPageHead>
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="앨범명·아티스트·VocaDB ID·추천 코멘트 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "추천 노출", label: "추천 노출" },
          { value: "미노출", label: "미노출" },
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
      <div>
        <AdminPanel>
          {list.pageRows.length === 0 ? (
            <AdminEmpty message="등록된 앨범이 없습니다" searching={list.isFiltered} />
          ) : (
            <>
            <table className="admin-table min-w-[680px]">
              <thead>
                <tr>
                  <th className="w-12">
                    <AdminSelectAllCheckbox
                      checked={isAllSelected}
                      indeterminate={isSomeSelected}
                      onChange={handleSelectAll}
                      ariaLabel="현재 페이지 전체 선택"
                      className={checkboxClass}
                    />
                  </th>
                  <th className="w-20">순서</th>
                  <th>앨범</th>
                  <th className="w-28">추천 노출</th>
                  <th className="w-32 text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                {list.pageRows.map((album) => (
                  <tr
                    key={album.id}
                    data-selected={selectedIds.has(album.id) || undefined}
                  >
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(album.id)}
                        onChange={() => handleSelectOne(album.id)}
                        aria-label={`${albumLabel(album)} 선택`}
                        className={checkboxClass}
                        style={{ accentColor: "var(--accent)" }}
                      />
                    </td>
                    <td className="font-mono">{album.order}</td>
                    <td>
                      <div className="flex min-w-0 items-center gap-3">
                        {album.coverUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={album.coverUrl}
                            alt=""
                            className="h-11 w-11 flex-none rounded-md object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          {album.vocadb_id != null ? (
                            <a
                              href={`https://vocadb.net/Al/${album.vocadb_id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="line-clamp-2 font-medium leading-snug transition-colors hover:text-[var(--accent)] hover:underline"
                            >
                              {albumLabel(album)}
                            </a>
                          ) : (
                            <span className="line-clamp-2 font-medium leading-snug">
                              {albumLabel(album)}
                            </span>
                          )}
                          <p className="mt-1 truncate text-xs text-[var(--muted)]">
                            {[
                              album.artistString || album.artist,
                              album.vocadb_id != null
                                ? `#${album.vocadb_id}`
                                : "직접 등록",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <AdminSwitch
                        checked={album.is_featured}
                        onChange={() => toggleFeatured(album)}
                        label={`${albumLabel(album)} 추천 노출`}
                        disabled={togglingId === album.id}
                      />
                    </td>
                    <td>
                      <AdminRowActions
                        itemName={albumLabel(album)}
                        onEdit={() => openEdit(album)}
                        onDelete={() => {
                          setDeleteError(null);
                          setDeleteTarget({
                            ids: [album.id],
                            name: albumLabel(album),
                          });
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
              items={list.pageRows.map((album) => ({
                key: album.id,
                media: album.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={album.coverUrl}
                    alt=""
                    className="h-10 w-10 flex-none rounded-md object-cover"
                  />
                ) : undefined,
                title: albumLabel(album),
                itemName: albumLabel(album),
                meta: (
                  <>
                    <AdminBadge tone={album.is_featured ? "mint" : "neutral"}>
                      {album.is_featured ? "추천 노출" : "미노출"}
                    </AdminBadge>
                    <span>순서 {album.order}</span>
                  </>
                ),
                meta2: (
                  <span className="min-w-0 truncate">
                    {album.artistString ||
                      album.artist ||
                      (album.vocadb_id != null
                        ? `VocaDB #${album.vocadb_id}`
                        : "직접 등록")}
                  </span>
                ),
                checked: selectedIds.has(album.id),
                onCheck: () => handleSelectOne(album.id),
                checkLabel: `${albumLabel(album)} 선택`,
                toggle: (
                  <AdminSwitch
                    checked={album.is_featured}
                    onChange={() => toggleFeatured(album)}
                    label={`${albumLabel(album)} 추천 노출`}
                    disabled={togglingId === album.id}
                  />
                ),
                onEdit: () => openEdit(album),
                onDelete: () => {
                  setDeleteError(null);
                  setDeleteTarget({
                    ids: [album.id],
                    name: albumLabel(album),
                  });
                },
                details: [
                  { label: "앨범", value: albumLabel(album) },
                  ...(album.artistString
                    ? [{ label: "아티스트", value: album.artistString }]
                    : []),
                  { label: "순서", value: album.order },
                  album.vocadb_id != null
                    ? {
                        label: "VocaDB ID",
                        value: (
                          <a
                            href={`https://vocadb.net/Al/${album.vocadb_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-[var(--accent)] hover:underline"
                          >
                            #{album.vocadb_id}
                          </a>
                        ),
                      }
                    : { label: "등록 방식", value: "직접 등록" },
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
        open={isModalOpen}
        title={editing ? "앨범 수정" : "앨범 등록"}
        description={
          mode === "manual"
            ? "VocaDB에 없는 앨범을 직접 입력해 등록합니다. 제목만 필수이고 나머지는 선택입니다."
            : "VocaDB에서 불러온 정보를 수정해 저장할 수 있습니다. 저장한 수정본은 VocaDB 원본이 바뀌어도 유지됩니다."
        }
        onClose={() => setIsModalOpen(false)}
        wide
      >
        <div
          className="mb-4 grid grid-cols-2 gap-1 rounded-full border-[1.5px] border-[var(--line)] p-1"
          role="tablist"
          aria-label="앨범 등록 방식"
        >
          {(
            [
              ["vocadb", "VocaDB에서 가져오기"],
              ["manual", "직접 등록"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => {
                setMode(value);
                setError(null);
                if (value === "manual") {
                  // 선택해 둔 VocaDB 트랙·링크는 직접 추가 행으로 옮겨 잃지 않게 한다.
                  setCustomTracks((prev) => [
                    ...allTracks
                      .filter((_, index) => selectedTracks.has(index))
                      .map((track) => ({
                        name: track.name,
                        length: formatTrackLength(track.lengthSeconds),
                      })),
                    ...prev,
                  ]);
                  setCustomLinks((prev) => [
                    ...allLinks
                      .filter((_, index) => selectedLinks.has(index))
                      .map(({ description, url }) => ({ description, url })),
                    ...prev,
                  ]);
                  setAllTracks([]);
                  setSelectedTracks(new Set());
                  setAllLinks([]);
                  setSelectedLinks(new Set());
                }
              }}
              className={`min-h-10 rounded-full px-3 text-sm font-bold transition-colors ${
                mode === value
                  ? "bg-[var(--ink)] text-[var(--bg)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "vocadb" && (
          <>
        <AdminField label="VocaDB 앨범 검색" hint="검색 결과가 없으면 ID를 직접 입력하세요" htmlFor="album-search-query">
          <div className="flex gap-2">
            <input
              id="album-search-query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              placeholder="앨범명 검색"
              className="admin-input"
            />
            <button
              type="button"
              onClick={search}
              disabled={searching}
              className="admin-btn flex-none"
            >
              <Search className="h-4 w-4" aria-hidden />
              {searching ? "검색 중" : "검색"}
            </button>
          </div>
          {searchState === "error" && (
            <p className="mt-3 text-sm font-medium text-[var(--danger-ink)]" role="alert">
              VocaDB 검색에 실패했습니다. 잠시 후 다시 시도하거나 ID를 직접 입력하세요.
            </p>
          )}
          {searchState === "empty" && (
            <p className="mt-3 text-sm text-[var(--muted)]">
              검색 결과가 없습니다. 앨범명을 확인하거나 ID를 직접 입력하세요.
            </p>
          )}
          {results.length > 0 && (
            <ScrollableList maxHeightClass="max-h-56" className="mt-3">
              {results.map((result) => (
                <li key={result.vocadbId}>
                  <button
                    type="button"
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        vocadbId: String(result.vocadbId),
                        label: `${result.name} — ${result.artistString}`,
                      }));
                      void loadDetail(result.vocadbId, true);
                    }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-[var(--hover-surface)] ${
                      form.vocadbId === String(result.vocadbId)
                        ? "bg-[var(--mint-chip)]"
                        : ""
                    }`}
                  >
                    {result.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={result.coverUrl}
                        alt=""
                        className="h-10 w-10 flex-none rounded-md object-cover"
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-[var(--ink)]">
                        {result.name}
                      </span>
                      <span className="block truncate text-xs text-[var(--muted)]">
                        {result.artistString}
                        {result.releaseYear ? ` · ${result.releaseYear}` : ""} · #
                        {result.vocadbId}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ScrollableList>
          )}
        </AdminField>

        <AdminField
          label="VocaDB 앨범 ID"
          hint={form.label ? `(${form.label})` : undefined}
        >
          <input
            value={form.vocadbId}
            onChange={(e) =>
              setForm((f) => ({ ...f, vocadbId: e.target.value, label: "" }))
            }
            placeholder="예: 47"
            inputMode="numeric"
            className="admin-input"
          />
        </AdminField>
          </>
        )}

        <div className="mt-4 flex items-stretch gap-3 sm:gap-4">
          {form.coverUrl ? (
            <div className="aspect-square w-24 flex-none self-start overflow-hidden rounded-[11px] border-[1.5px] border-[var(--line)] sm:w-[132px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={form.coverUrl}
                alt=""
                className="block h-full w-full object-cover"
              />
            </div>
          ) : (
            <div
              aria-hidden
              className="flex aspect-square w-24 flex-none items-center justify-center self-start rounded-[11px] border-[1.5px] border-dashed border-[var(--line)] text-xs font-bold text-[var(--muted)] sm:w-[132px]"
            >
              표지 없음
            </div>
          )}
          <div className="grid min-w-0 flex-1 content-between gap-2 [&>*]:mt-0">
            <AdminField label="앨범 제목" hint={mode === "manual" ? "(필수)" : undefined}>
              <input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={mode === "manual" ? "앨범 제목" : "VocaDB에서 불러온 제목"}
                className="admin-input"
              />
            </AdminField>
            <AdminField label="아티스트">
              <input
                value={form.artist}
                onChange={(e) => setForm((f) => ({ ...f, artist: e.target.value }))}
                placeholder="아티스트명"
                className="admin-input"
              />
            </AdminField>
          </div>
        </div>

        <AdminField label="발매 연도">
          <input
            value={form.releaseYear}
            onChange={(e) =>
              setForm((f) => ({ ...f, releaseYear: e.target.value }))
            }
            placeholder="예: 2025"
            inputMode="numeric"
            className="admin-input"
          />
        </AdminField>

        <AdminField label="발매일" hint="(선택)">
          <input
            type="date"
            value={form.releaseDate}
            onChange={(e) =>
              setForm((f) => ({ ...f, releaseDate: e.target.value }))
            }
            className="admin-input min-w-0 max-w-full"
          />
        </AdminField>

        <AdminField label="표지 이미지 URL" hint="(https 주소 또는 파일 업로드)">
          <div className="flex gap-2">
            <input
              value={form.coverUrl}
              onChange={(e) => setForm((f) => ({ ...f, coverUrl: e.target.value }))}
              placeholder="https://…"
              className="admin-input min-w-0 flex-1"
            />
            <button
              type="button"
              disabled={coverUploading}
              onClick={() => coverFileInputRef.current?.click()}
              className="admin-btn flex-none disabled:opacity-40"
            >
              <ImageUp size={16} aria-hidden />
              {coverUploading ? "업로드 중…" : "업로드"}
            </button>
            <input
              ref={coverFileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleCoverUpload(file);
              }}
            />
          </div>
        </AdminField>

        <AdminField label="앨범 종류" hint="(예: 정규 앨범, 컴필레이션)">
          <input
            value={form.discType}
            onChange={(e) =>
              setForm((f) => ({ ...f, discType: e.target.value }))
            }
            placeholder="앨범 종류"
            className="admin-input"
          />
        </AdminField>

        <AdminField label="장르" hint="(쉼표로 구분)">
          <input
            value={form.genres}
            onChange={(e) =>
              setForm((f) => ({ ...f, genres: e.target.value }))
            }
            placeholder="예: trance, pop"
            className="admin-input"
          />
        </AdminField>

        <AdminField label="사용 보컬로이드" hint="(쉼표로 구분)">
          <input
            value={form.vocalists}
            onChange={(e) =>
              setForm((f) => ({ ...f, vocalists: e.target.value }))
            }
            placeholder="예: 하츠네 미쿠, GUMI"
            className="admin-input"
          />
        </AdminField>

        <AdminField label="참여 프로듀서" hint="(쉼표로 구분)">
          <input
            value={form.producers}
            onChange={(e) =>
              setForm((f) => ({ ...f, producers: e.target.value }))
            }
            placeholder="예: DECO*27"
            className="admin-input"
          />
        </AdminField>

        <AdminField
          label="추천 트랙 선택"
          hint={detailLoading ? "(불러오는 중…)" : "(체크한 곡만 앨범 페이지에 표시)"}
        >
          {allTracks.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              {mode === "manual"
                ? "아래에서 추천 트랙을 직접 추가하세요."
                : "앨범을 선택하면 VocaDB 트랙 목록이 표시됩니다."}
            </p>
          ) : (
            <ScrollableList>
              {allTracks.map((track, index) => (
                <li key={`${track.name}-${index}`}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-[var(--hover-surface)]">
                    <input
                      type="checkbox"
                      checked={selectedTracks.has(index)}
                      onChange={() =>
                        setSelectedTracks((prev) => {
                          const next = new Set(prev);
                          if (next.has(index)) next.delete(index);
                          else next.add(index);
                          return next;
                        })
                      }
                      className="h-5 w-5 flex-none"
                      style={{ accentColor: "var(--accent)" }}
                    />
                    <span className="w-6 flex-none text-right font-mono text-xs text-[var(--muted)]">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">
                      {track.name}
                    </span>
                    {track.lengthSeconds !== null && (
                      <span className="flex-none text-xs text-[var(--muted)]">
                        {Math.floor(track.lengthSeconds / 60)}:
                        {String(track.lengthSeconds % 60).padStart(2, "0")}
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ScrollableList>
          )}
          <div className="mt-3 grid gap-2">
            <p className="text-[13px] font-bold text-[var(--muted)]">
              {mode === "manual" ? "추천 트랙 직접 추가" : "목록에 없는 곡 직접 추가"}
            </p>
            {customTracks.map((track, index) => (
              <div key={index} className="flex min-w-0 flex-wrap gap-2 sm:flex-nowrap">
                <input
                  value={track.name}
                  onChange={(e) =>
                    setCustomTracks((prev) =>
                      prev.map((item, i) =>
                        i === index ? { ...item, name: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="트랙 제목"
                  aria-label={`직접 추가 트랙 ${index + 1} 제목`}
                  className="admin-input min-w-0 flex-1"
                />
                <input
                  value={track.length}
                  onChange={(e) =>
                    setCustomTracks((prev) =>
                      prev.map((item, i) =>
                        i === index ? { ...item, length: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="길이 3:24"
                  aria-label={`직접 추가 트랙 ${index + 1} 길이 (선택)`}
                  className="admin-input w-24 flex-none"
                />
                <button
                  type="button"
                  aria-label={`직접 추가 트랙 ${index + 1} 위로`}
                  disabled={index === 0}
                  onClick={() =>
                    setCustomTracks((prev) => {
                      const next = [...prev];
                      [next[index - 1], next[index]] = [next[index], next[index - 1]];
                      return next;
                    })
                  }
                  className="admin-btn flex-none px-2 disabled:opacity-40"
                >
                  <ChevronUp className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`직접 추가 트랙 ${index + 1} 아래로`}
                  disabled={index === customTracks.length - 1}
                  onClick={() =>
                    setCustomTracks((prev) => {
                      const next = [...prev];
                      [next[index + 1], next[index]] = [next[index], next[index + 1]];
                      return next;
                    })
                  }
                  className="admin-btn flex-none px-2 disabled:opacity-40"
                >
                  <ChevronDown className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`직접 추가 트랙 ${index + 1} 삭제`}
                  onClick={() =>
                    setCustomTracks((prev) => prev.filter((_, i) => i !== index))
                  }
                  className="admin-btn flex-none px-2"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setCustomTracks((prev) => [...prev, { name: "", length: "" }])
              }
              disabled={selectedTracks.size + customTracks.length >= 50}
              className="admin-btn justify-self-start disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden /> 트랙 추가
            </button>
          </div>
        </AdminField>

        <AdminField
          label="구매·스트리밍 링크 선택"
          hint={
            detailLoading
              ? "(불러오는 중…)"
              : "(구매·스트리밍은 기본 체크, 체크한 링크만 버튼 표시, 최대 10개)"
          }
        >
          {allLinks.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              {mode === "manual"
                ? "아래에서 링크를 직접 추가하세요."
                : "앨범을 선택하면 VocaDB 링크 목록이 표시됩니다."}
            </p>
          ) : (
            <ScrollableList maxHeightClass="max-h-48">
              {allLinks.map((link, index) => {
                const checked = selectedLinks.has(index);
                const filledCustomCount = customLinks.filter(
                  (item) => item.description.trim() || item.url.trim(),
                ).length;
                return (
                  <li key={`${link.url}-${index}`}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-[var(--hover-surface)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          !checked &&
                          selectedLinks.size + filledCustomCount >= 10
                        }
                        onChange={() =>
                          setSelectedLinks((prev) => {
                            const next = new Set(prev);
                            if (next.has(index)) next.delete(index);
                            else next.add(index);
                            return next;
                          })
                        }
                        className="h-5 w-5 flex-none disabled:opacity-40"
                        style={{ accentColor: "var(--accent)" }}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">
                        {link.description}
                      </span>
                      <span
                        className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          link.category === "Commercial"
                            ? "bg-[var(--mint-chip)] text-[var(--accent)]"
                            : "bg-[var(--surface)] text-[var(--muted)]"
                        }`}
                      >
                        {albumLinkCategoryLabel(link.category)}
                      </span>
                      <span className="max-w-[32%] flex-none truncate text-xs text-[var(--muted)]">
                        {linkDomain(link.url)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ScrollableList>
          )}
          <div className="mt-3 grid gap-2">
            <p className="text-[13px] font-bold text-[var(--muted)]">
              {mode === "manual" ? "링크 직접 추가" : "목록에 없는 링크 직접 추가"}
            </p>
            {customLinks.map((link, index) => (
              <div key={index} className="flex min-w-0 gap-2">
                <input
                  value={link.description}
                  onChange={(e) =>
                    setCustomLinks((prev) =>
                      prev.map((item, i) =>
                        i === index
                          ? { ...item, description: e.target.value }
                          : item,
                      ),
                    )
                  }
                  placeholder="이름 (예: BOOTH)"
                  aria-label={`직접 추가 링크 ${index + 1} 이름`}
                  className="admin-input w-28 flex-none sm:w-36"
                />
                <input
                  value={link.url}
                  onChange={(e) =>
                    setCustomLinks((prev) =>
                      prev.map((item, i) =>
                        i === index ? { ...item, url: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="https://…"
                  aria-label={`직접 추가 링크 ${index + 1} URL`}
                  className="admin-input min-w-0 flex-1"
                />
                <button
                  type="button"
                  aria-label={`직접 추가 링크 ${index + 1} 삭제`}
                  onClick={() =>
                    setCustomLinks((prev) =>
                      prev.filter((_, i) => i !== index),
                    )
                  }
                  className="admin-btn flex-none px-2"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setCustomLinks((prev) => [...prev, { description: "", url: "" }])
              }
              disabled={selectedLinks.size + customLinks.length >= 10}
              className="admin-btn justify-self-start disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden /> 링크 추가
            </button>
          </div>
        </AdminField>

        <AdminField label="추천 코멘트" hint="(선택) 앨범 페이지에 공개 표시">
          <textarea
            value={form.comment}
            onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))}
            placeholder="왜 이 앨범을 추천하는지 한국어로 적어주세요"
            rows={4}
            className="admin-input"
          />
        </AdminField>

        <AdminToggleField
          label="추천 노출"
          hint="추천 지정 중 순서 기준 메인 앞 4장·쇼케이스 앞 5장까지만 표시"
          checked={form.isFeatured}
          onChange={(next) => setForm((f) => ({ ...f, isFeatured: next }))}
        />

        <AdminField
          label="순서"
          hint={editing ? "(비우면 기존 순서 유지)" : "(비우면 자동)"}
        >
          <input
            value={form.order}
            onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))}
            placeholder={editing ? "기존 순서 유지" : "자동"}
            inputMode="numeric"
            className="admin-input"
          />
        </AdminField>

        <AdminError error={error} />
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {mode === "vocadb" ? (
            <button
              type="button"
              onClick={() => setReloadConfirm(true)}
              disabled={detailLoading || !form.vocadbId}
              className="admin-btn mr-auto"
            >
              {detailLoading ? "불러오는 중…" : "VocaDB에서 다시 불러오기"}
            </button>
          ) : (
            <span className="mr-auto" />
          )}
          <button
            type="button"
            onClick={() => setIsModalOpen(false)}
            className="admin-btn"
          >
            취소
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="admin-btn admin-btn-primary"
          >
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>
      </AdminFormModal>

      <AdminConfirmModal
        open={reloadConfirm}
        title="VocaDB에서 다시 불러오기"
        description="제목·아티스트·발매연도·표지·추천 트랙·구매·스트리밍 링크를 VocaDB 값으로 덮어씁니다. 저장하기 전까지는 DB에 반영되지 않습니다."
        confirmLabel="다시 불러오기"
        loadingLabel="불러오는 중…"
        confirmTone="primary"
        loading={detailLoading}
        onCancel={() => setReloadConfirm(false)}
        onConfirm={() => {
          setReloadConfirm(false);
          const vocadbId = Number(form.vocadbId);
          if (Number.isInteger(vocadbId) && vocadbId > 0) {
            void loadDetail(vocadbId, true);
          }
        }}
      />

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="앨범 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 앨범 목록에서 사라지며, 복구 관리로 이동해 관리자가 복구할 수 있습니다."
        loading={deleteLoading}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
