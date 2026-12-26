"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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
} from "@/components/admin/AdminUI";
import { adminToast, adminToastTarget } from "@/components/admin/AdminToast";

interface VocaBirthday {
  id: number;
  name: string;
  date: Date;
  color: string;
}

interface BirthdayManagementClientProps {
  initialBirthdays: VocaBirthday[];
}

/** 저장된 날짜(UTC 자정)에서 월/일만 뽑아 다음 생일 D-day를 계산 */
function birthdayInfo(date: Date) {
  const d = new Date(date);
  const month = d.getUTCMonth();
  const day = d.getUTCDate();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let next = new Date(today.getFullYear(), month, day);
  if (next < today) next = new Date(today.getFullYear() + 1, month, day);
  const diff = Math.round((next.getTime() - today.getTime()) / 86400000);
  return {
    mmdd: `${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    month: month + 1,
    diff,
    label: diff === 0 ? "오늘 생일" : `D-${diff}`,
  };
}

export default function BirthdayManagementClient({ initialBirthdays }: BirthdayManagementClientProps) {
  const [birthdays, setBirthdays] = useState(initialBirthdays);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentBirthday, setCurrentBirthday] = useState<VocaBirthday | null>(null);
  const [formData, setFormData] = useState({ name: "", date: "", color: "#39C5BB" });
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: number[]; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setBirthdays(initialBirthdays);
  }, [initialBirthdays]);

  const list = useAdminList(
    birthdays,
    (b) => `${b.name} ${birthdayInfo(b.date).mmdd}`,
    (b, filter) => {
      if (filter === "오늘 생일") return birthdayInfo(b.date).diff === 0;
      if (filter === "이번 달") return birthdayInfo(b.date).month === new Date().getMonth() + 1;
      return true;
    },
    () => setSelectedIds(new Set()),
  );

  const isAllSelected =
    list.pageRows.length > 0 &&
    list.pageRows.every((birthday) => selectedIds.has(birthday.id));

  const isSomeSelected =
    list.pageRows.some((birthday) => selectedIds.has(birthday.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      list.pageRows.forEach((birthday) =>
        checked ? next.add(birthday.id) : next.delete(birthday.id),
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

  const openModal = (birthday?: VocaBirthday) => {
    setFormError(null);
    if (birthday) {
      setCurrentBirthday(birthday);
      setFormData({
        name: birthday.name,
        date: new Date(birthday.date).toISOString().split("T")[0],
        color: birthday.color,
      });
    } else {
      setCurrentBirthday(null);
      setFormData({ name: "", date: "", color: "#39C5BB" });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentBirthday(null);
    setFormData({ name: "", date: "", color: "#39C5BB" });
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const url = currentBirthday ? `/api/birthdays/${currentBirthday.id}` : "/api/birthdays";
      const method = currentBirthday ? "PATCH" : "POST";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!response.ok) {
        setFormError(await adminErrorMessage(response, "저장에 실패했습니다."));
        return;
      }
      const saved = (await response.json()) as VocaBirthday;
      setBirthdays((prev) =>
        currentBirthday
          ? prev.map((b) => (b.id === saved.id ? saved : b))
          : [...prev, saved],
      );
      closeModal();
      adminToast.success(
        `${adminToastTarget(saved.name, "생일")} 생일을 ${currentBirthday ? "수정" : "등록"}했습니다.`,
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
      const response = await fetch(`/api/birthdays`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setBirthdays((prev) => prev.filter((b) => !removed.has(b.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !removed.has(id))));
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "생일")}을(를) 삭제했습니다. 삭제 관리에서 복구할 수 있습니다.`,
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
      <AdminPageHead
        title="생일"
        description="한국 시간 기준 생일 당일에는 메인 페이지에 생일 팝업과 폭죽 효과가 표시되고, 같은 데이터가 푸터 생일 위젯에도 쓰입니다."
        addLabel="생일 등록"
        onAdd={() => openModal()}
      />
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="캐릭터명·날짜(MM-DD) 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "오늘 생일", label: "오늘 생일" },
          { value: "이번 달", label: "이번 달" },
        ]}
        filter={list.filter}
        onFilterChange={list.setFilter}
        total={list.filtered.length}
        selectedCount={selectedIds.size}
        onDeleteSelected={() => {
          setDeleteError(null);
          setDeleteTarget({ ids: [...selectedIds], name: `선택한 ${selectedIds.size}개 항목` });
        }}
      />

      <AdminPanel>
        {list.pageRows.length === 0 ? (
          <AdminEmpty message="등록된 생일이 없습니다" searching={list.isFiltered} />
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
                <th>캐릭터</th>
                <th>생일</th>
                <th>다음 생일</th>
                <th className="text-right">관리</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((birthday) => {
                const info = birthdayInfo(birthday.date);
                return (
                  <tr key={birthday.id} data-selected={selectedIds.has(birthday.id)}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(birthday.id)}
                        onChange={() => handleSelectOne(birthday.id)}
                        aria-label={`${birthday.name} 선택`}
                        className="h-6 w-6 cursor-pointer accent-miku-400"
                      />
                    </td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 flex-none rounded-full"
                          style={{ backgroundColor: birthday.color }}
                          aria-hidden
                        />
                        <div>
                          <b className="font-bold">{birthday.name}</b>
                          <span className="ml-2 font-mono text-xs text-[var(--muted)]">
                            {birthday.color}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="font-mono">{info.mmdd}</td>
                    <td>
                      <AdminBadge tone={info.diff === 0 ? "pink" : "mint"}>{info.label}</AdminBadge>
                    </td>
                    <td>
                      <AdminRowActions
                        itemName={birthday.name}
                        onEdit={() => openModal(birthday)}
                        onDelete={() => {
                          setDeleteError(null);
                          setDeleteTarget({ ids: [birthday.id], name: birthday.name });
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <AdminMobileList
            selectAll={{
              checked: isAllSelected,
              indeterminate: isSomeSelected,
              onChange: handleSelectAll,
              label: "현재 페이지 전체 선택",
            }}
            items={list.pageRows.map((birthday) => {
              const info = birthdayInfo(birthday.date);
              return {
                key: birthday.id,
                media: (
                  <span
                    className="h-2.5 w-2.5 flex-none rounded-full"
                    style={{ backgroundColor: birthday.color }}
                    aria-hidden
                  />
                ),
                title: birthday.name,
                itemName: birthday.name,
                meta: (
                  <>
                    <span className="font-mono">{info.mmdd}</span>
                    <AdminBadge tone={info.diff === 0 ? "pink" : "mint"}>
                      {info.label}
                    </AdminBadge>
                  </>
                ),
                meta2: (
                  <span className="font-mono">
                    {new Date(birthday.date).toISOString().slice(0, 10)} ·{" "}
                    {birthday.color}
                  </span>
                ),
                checked: selectedIds.has(birthday.id),
                onCheck: () => handleSelectOne(birthday.id),
                checkLabel: `${birthday.name} 선택`,
                onEdit: () => openModal(birthday),
                editLabel: "수정",
                onDelete: () => {
                  setDeleteError(null);
                  setDeleteTarget({ ids: [birthday.id], name: birthday.name });
                },
                deleteLabel: "삭제",
                details: [
                  {
                    label: "생일 (출시일)",
                    value: new Date(birthday.date).toISOString().slice(0, 10),
                  },
                  { label: "다음 생일", value: info.label },
                  { label: "컬러", value: birthday.color },
                ],
              };
            })}
          />
          </>
        )}
      </AdminPanel>
      <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <AdminFormModal
        open={isModalOpen}
        title={currentBirthday ? "생일 수정" : "생일 등록"}
        description="캐릭터명으로 VocaDB 프로필 이미지를 검색합니다. 두 명을 함께 표시하려면 이름 사이에 &를 넣으세요."
        onClose={closeModal}
      >
        <form onSubmit={handleSubmit}>
          <AdminField label="캐릭터명" hint="VocaDB 프로필 이미지 검색 기준">
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="admin-input"
              placeholder="예: 하츠네 미쿠"
              required
            />
          </AdminField>
          <AdminField label="생일 (출시일)" hint="연도는 주년 계산에 사용됩니다">
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              className="admin-input"
              required
            />
          </AdminField>
          <AdminField label="캐릭터 컬러" hint="#RRGGBB 형식 · 예: #39C5BB" htmlFor="birthday-color">
            <div className="flex gap-2.5">
              <input
                type="color"
                value={formData.color}
                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                aria-label="컬러 선택"
                className="h-10 w-12 flex-none cursor-pointer rounded-[10px] border-[1.5px] border-[var(--line)] bg-[var(--card)] p-1"
              />
              <input
                id="birthday-color"
                type="text"
                value={formData.color}
                onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                className="admin-input font-mono"
                placeholder="#000000"
                required
              />
            </div>
          </AdminField>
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

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="생일 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 생일 목록과 팝업 대상에서 제외되며, 삭제 관리로 이동해 관리자가 복구할 수 있습니다."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
