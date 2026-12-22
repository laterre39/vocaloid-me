"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  AdminConfirmModal,
  AdminEmpty,
  AdminError,
  AdminField,
  AdminMobileList,
  AdminPager,
  AdminPanel,
  AdminSelectAllCheckbox,
  AdminRowActions,
  AdminToolbar,
  adminErrorMessage,
  useAdminList,
} from "@/components/admin/AdminUI";
import { adminToast, adminToastTarget } from "@/components/admin/AdminToast";

interface WhiteListEntry {
  id: number;
  email: string;
  memo: string | null;
}

interface WhitelistManagementClientProps {
  initialWhitelist: WhiteListEntry[];
}

export default function WhitelistManagementClient({
  initialWhitelist,
}: WhitelistManagementClientProps) {
  const [whitelist, setWhitelist] = useState(initialWhitelist);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [formData, setFormData] = useState({ email: "", memo: "" });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: number[]; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setWhitelist(initialWhitelist);
  }, [initialWhitelist]);

  const list = useAdminList(
    whitelist,
    (w) => `${w.email} ${w.memo ?? ""}`,
    undefined,
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((entry) => selectedIds.has(entry.id));

  const isSomeSelected =
    list.pageRows.some((entry) => selectedIds.has(entry.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((entry) =>
        checked ? next.add(entry.id) : next.delete(entry.id),
      );
      return next;
    });
  };

  const handleSelectOne = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const response = await fetch("/api/whitelist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!response.ok) {
        setFormError(await adminErrorMessage(response, "저장에 실패했습니다."));
        return;
      }
      const saved = (await response.json()) as WhiteListEntry;
      setWhitelist((prev) => [saved, ...prev]);
      setFormData({ email: "", memo: "" });
      adminToast.success(
        `${adminToastTarget(saved.email, "이메일")}을(를) 화이트리스트에 추가했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setFormError("저장에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/whitelist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setWhitelist((prev) => prev.filter((w) => !removed.has(w.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !removed.has(id))));
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "화이트리스트 항목")}을(를) 삭제했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setDeleteError("삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          <AdminField label="이메일" hint="신규 가입을 허용할 주소">
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="admin-input"
              placeholder="example@email.com"
              required
            />
          </AdminField>
          <AdminField label="메모" hint="(선택)">
            <input
              type="text"
              value={formData.memo}
              onChange={(e) => setFormData({ ...formData, memo: e.target.value })}
              className="admin-input"
              placeholder="누구인지 알아볼 수 있는 메모"
            />
          </AdminField>
        </div>
        <AdminError error={formError} />
        <div className="mt-4 flex justify-end">
          <button type="submit" disabled={loading} className="admin-btn admin-btn-primary">
            <Plus className="h-4 w-4" aria-hidden />
            {loading ? "추가 중..." : "추가"}
          </button>
        </div>
      </form>

      <p className="mt-4 text-[13px] leading-[1.55] text-[var(--muted)]">
        화이트리스트는 신규 가입을 허용할 이메일 목록입니다. 가입 직후에는 일반
        (권한 없음) 상태라 유저 관리에서 에디터 역할과 기능 권한을 부여해야
        어드민에 접근할 수 있습니다. 처음 가입할 때 사용한 Google·네이버 중 하나로만
        로그인할 수 있습니다. 목록에서 삭제해도 이미 가입한 유저는 계속 로그인할 수
        있으니, 접근을 막으려면 유저 관리에서 역할을 일반 (권한 없음)으로 바꾸거나
        유저를 삭제하세요.
      </p>

      <div className="mt-6">
        <AdminToolbar
          query={list.query}
          onQueryChange={list.setQuery}
          placeholder="이메일·메모 검색"
          total={list.filtered.length}
          selectedCount={selectedIds.size}
          onDeleteSelected={() => {
            setDeleteError(null);
            setDeleteTarget({ ids: [...selectedIds], name: `선택한 ${selectedIds.size}개 항목` });
          }}
        />
        <AdminPanel>
          {list.pageRows.length === 0 ? (
            <AdminEmpty message="등록된 화이트리스트가 없습니다" searching={list.isFiltered} hint="신규 가입을 허용할 이메일을 위에 추가하세요." />
          ) : (
            <>
            <table className="admin-table">
              <thead>
                <tr>
                  <th className="w-12">
                    <AdminSelectAllCheckbox
                      checked={isAllSelected}
                      indeterminate={isSomeSelected}
                      onChange={handleSelectAll}
                      ariaLabel="현재 페이지 전체 선택"
                      className="h-6 w-6 cursor-pointer accent-miku-400"
                    />
                  </th>
                  <th>이메일</th>
                  <th>메모</th>
                  <th className="text-right">관리</th>
                </tr>
              </thead>
              <tbody>
                {list.pageRows.map((entry) => (
                  <tr key={entry.id} data-selected={selectedIds.has(entry.id)}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(entry.id)}
                        onChange={() => handleSelectOne(entry.id)}
                        aria-label={`${entry.email} 선택`}
                        className="h-6 w-6 cursor-pointer accent-miku-400"
                      />
                    </td>
                    <td>
                      <b className="font-bold">{entry.email}</b>
                    </td>
                    <td className="text-[var(--muted)]">{entry.memo || "—"}</td>
                    <td>
                      <AdminRowActions
                        itemName={entry.email}
                        onDelete={() => {
                          setDeleteError(null);
                          setDeleteTarget({ ids: [entry.id], name: entry.email });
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
              items={list.pageRows.map((entry) => ({
                key: entry.id,
                title: entry.email,
                itemName: entry.email,
                meta: entry.memo || "메모 없음",
                meta2: <span>신규 가입 허용 이메일</span>,
                checked: selectedIds.has(entry.id),
                onCheck: () => handleSelectOne(entry.id),
                checkLabel: `${entry.email} 선택`,
                onDelete: () => {
                  setDeleteError(null);
                  setDeleteTarget({ ids: [entry.id], name: entry.email });
                },
                deleteLabel: "삭제",
                details: [
                  { label: "이메일", value: entry.email },
                  { label: "메모", value: entry.memo || "-" },
                ],
              }))}
            />
            </>
          )}
        </AdminPanel>
        <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />
      </div>

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="화이트리스트 삭제"
        targetName={deleteTarget?.name}
        description="삭제해도 이미 가입한 유저는 계속 로그인할 수 있습니다. 접근을 막으려면 유저 관리에서 역할을 일반 (권한 없음)으로 바꾸거나 유저를 삭제하세요."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
