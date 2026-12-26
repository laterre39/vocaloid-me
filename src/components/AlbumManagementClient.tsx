"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, Search } from "lucide-react";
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

export interface AlbumRow {
  id: number;
  vocadb_id: number;
  comment: string | null;
  is_featured: boolean;
  order: number;
  // 순서 조정 화면 표시용 메타데이터 (VocaDB 조회 실패 시 없음)
  name?: string;
  artistString?: string;
  coverUrl?: string | null;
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

const albumLabel = (album: Pick<AlbumRow, "name" | "vocadb_id">) =>
  album.name?.trim() || `VocaDB #${album.vocadb_id}`;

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
  });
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
    (album) => `${album.name ?? ""} ${album.artistString ?? ""} #${album.vocadb_id} ${album.vocadb_id} ${album.comment ?? ""}`,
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

  const openCreate = () => {
    setEditing(null);
    setForm({ vocadbId: "", label: "", comment: "", isFeatured: false, order: "" });
    setResults([]);
    setQuery("");
    setError(null);
    setIsModalOpen(true);
  };

  useAutoOpenCreate(openCreate);

  const openEdit = (album: AlbumRow) => {
    setEditing(album);
    setForm({
      vocadbId: String(album.vocadb_id),
      label: album.name
        ? `${album.name}${album.artistString ? ` — ${album.artistString}` : ""}`
        : `VocaDB #${album.vocadb_id}`,
      comment: album.comment ?? "",
      isFeatured: album.is_featured,
      order: String(album.order),
    });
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
    const vocadbId = Number(form.vocadbId);
    if (!Number.isInteger(vocadbId) || vocadbId <= 0) {
      setError("앨범을 검색해 선택하거나 VocaDB ID를 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = {
        vocadbId,
        comment: form.comment,
        isFeatured: form.isFeatured,
        order: form.order === "" ? undefined : Number(form.order),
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
        `${adminToastTarget(editing?.name ?? form.label.split(" — ")[0], "앨범")}을(를) ${editing ? "수정" : "등록"}했습니다.`,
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
          subtitle: album.artistString || `#${album.vocadb_id}`,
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
        description="VocaDB 앨범 ID와 추천 코멘트를 등록합니다. 추천 지정 앨범 중 순서 기준 앞 4장이 메인에, 앞 5장이 앨범 페이지 쇼케이스에 표시됩니다."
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
                          <a
                            href={`https://vocadb.net/Al/${album.vocadb_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="line-clamp-2 font-medium leading-snug transition-colors hover:text-[var(--accent)] hover:underline"
                          >
                            {albumLabel(album)}
                          </a>
                          <p className="mt-1 truncate text-xs text-[var(--muted)]">
                            {[album.artistString, `#${album.vocadb_id}`]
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
                    {album.artistString || `VocaDB #${album.vocadb_id}`}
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
                  {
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
        open={isModalOpen}
        title={editing ? "앨범 수정" : "앨범 등록"}
        description="메타데이터는 VocaDB에서 가져옵니다. 여기서는 앨범 ID·추천 코멘트·추천 노출·순서를 관리합니다. 존재하지 않는 ID는 공개 화면에 표시되지 않습니다."
        onClose={() => setIsModalOpen(false)}
      >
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
            <ul className="mt-3 max-h-56 divide-y divide-[var(--line)] overflow-y-auto rounded-[11px] border-[1.5px] border-[var(--line)]">
              {results.map((result) => (
                <li key={result.vocadbId}>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        vocadbId: String(result.vocadbId),
                        label: `${result.name} — ${result.artistString}`,
                      }))
                    }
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
            </ul>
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
        <div className="mt-6 flex justify-end gap-2">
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
