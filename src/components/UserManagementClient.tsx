"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppUser } from "@/services/userService";
import { ListChecks } from "lucide-react";
import Image from "next/image";
import WhitelistManagementClient from "./WhitelistManagementClient";
import {
  ADMIN_PERMISSIONS,
  PERMISSION_LABELS,
  PERMISSION_PRESETS,
  type AdminPermission,
} from "@/lib/permissions";
import {
  AdminBadge,
  AdminConfirmModal,
  AdminEmpty,
  AdminError,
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

interface WhiteListEntry {
  id: number;
  email: string;
  memo: string | null;
}

interface UserManagementClientProps {
  initialUsers: AppUser[];
  initialWhitelist: WhiteListEntry[];
  currentUserId: string;
  currentUserRole: string;
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "관리자",
  STAFF: "에디터",
  USER: "일반 (권한 없음)",
};

function roleLabel(role: string) {
  return ROLE_LABELS[role] ?? "일반 (권한 없음)";
}

function RoleBadge({ role }: { role: string }) {
  const tone = role === "ADMIN" ? "mint" : role === "STAFF" ? "warn" : "neutral";
  return <AdminBadge tone={tone}>{roleLabel(role)}</AdminBadge>;
}

/** 이미지 없거나 로드 실패 시 이니셜 원으로 대체 */
function UserAvatar({ user }: { user: AppUser }) {
  const [failed, setFailed] = useState(false);
  const initial = (user.name?.trim() || user.email?.trim() || "U").charAt(0).toUpperCase();
  if (!user.image || failed) {
    return (
      <span
        className="grid h-10 w-10 flex-none place-items-center rounded-full bg-miku-400 text-sm font-bold text-miku-ink"
        aria-hidden
      >
        {initial}
      </span>
    );
  }
  return (
    <Image
      unoptimized
      className="h-10 w-10 flex-none rounded-full object-cover"
      src={user.image}
      alt={user.name || "User"}
      width={40}
      height={40}
      onError={() => setFailed(true)}
    />
  );
}

export default function UserManagementClient({
  initialUsers,
  initialWhitelist,
  currentUserId,
  currentUserRole,
}: UserManagementClientProps) {
  const [users, setUsers] = useState(initialUsers);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [isWhitelistModalOpen, setIsWhitelistModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>("USER");
  const [selectedPermissions, setSelectedPermissions] = useState<
    AdminPermission[]
  >([]);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ ids: string[]; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setUsers(initialUsers);
  }, [initialUsers]);

  const list = useAdminList(
    users,
    (u) => `${u.name ?? ""} ${u.email ?? ""}`,
    (u, filter) => filter === "전체" || roleLabel(u.role) === filter,
    () => setSelectedIds(new Set()),
  );

  // 본인과 관리자 계정은 일괄 삭제 대상으로 선택할 수 없다.
  const isUnselectable = (user: AppUser) =>
    user.id === currentUserId || user.role === "ADMIN";
  // 개별 삭제 가능 기준은 API와 동일하다: 본인은 누구도, 관리자 계정은
  // 관리자만 삭제할 수 있다. 삭제할 수 없는 대상은 버튼을 숨긴다.
  const canDeleteUser = (user: AppUser) =>
    user.id !== currentUserId &&
    (currentUserRole === "ADMIN" || user.role !== "ADMIN");
  const selectablePageRows = list.pageRows.filter(
    (user) => !isUnselectable(user),
  );

  // 역할 변경 등으로 선택 불가해진 계정이 선택에 남아 있으면 걷어낸다.
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = new Set(
        [...prev].filter((id) => {
          const user = users.find((u) => u.id === id);
          return user !== undefined && !isUnselectable(user);
        }),
      );
      return next.size === prev.size ? prev : next;
    });
    // isUnselectable은 currentUserId에만 의존한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users, currentUserId]);

  const isAllSelected =
    selectablePageRows.length > 0 &&
    selectablePageRows.every((u) => selectedIds.has(u.id));

  const isSomeSelected =
    selectablePageRows.some((u) => selectedIds.has(u.id)) && !isAllSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      selectablePageRows.forEach((user) =>
        checked ? next.add(user.id) : next.delete(user.id),
      );
      return next;
    });
  };

  const handleSelectOne = (id: string) => {
    const user = users.find((u) => u.id === id);
    if (!user || isUnselectable(user)) return;
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const openRoleModal = (user: AppUser) => {
    setCurrentUser(user);
    setSelectedRole(user.role);
    setSelectedPermissions(
      ADMIN_PERMISSIONS.filter((permission) =>
        (user.permissions ?? []).includes(permission),
      ),
    );
    setRoleError(null);
    setIsRoleModalOpen(true);
  };

  const closeRoleModal = () => {
    setIsRoleModalOpen(false);
    setCurrentUser(null);
    setRoleError(null);
  };

  const handleRoleUpdate = async () => {
    if (loading || !currentUser) return;
    setLoading(true);
    setRoleError(null);
    try {
      const response = await fetch(`/api/users/${currentUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: selectedRole, permissions: selectedPermissions }),
      });
      if (!response.ok) {
        setRoleError(await adminErrorMessage(response, "역할 변경에 실패했습니다."));
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id
            ? { ...u, role: selectedRole, permissions: selectedPermissions }
            : u,
        ),
      );
      closeRoleModal();
      adminToast.success(
        `${adminToastTarget(currentUser.name ?? currentUser.email, "사용자")} 역할과 권한을 저장했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setRoleError("역할 변경에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/users`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: deleteTarget.ids }),
      });
      if (!response.ok) {
        setDeleteError(await adminErrorMessage(response, "사용자 삭제에 실패했습니다."));
        return;
      }
      const removed = new Set(deleteTarget.ids);
      setUsers((prev) => prev.filter((u) => !removed.has(u.id)));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !removed.has(id))));
      setDeleteTarget(null);
      adminToast.success(
        `${adminToastTarget(deleteTarget.name, "사용자")}을(를) 삭제했습니다.`,
      );
      router.refresh();
    } catch (error) {
      console.error(error);
      setDeleteError("사용자 삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <AdminPageHead
        title="유저"
        description="화이트리스트에 등록된 이메일만 Google·네이버로 신규 가입할 수 있습니다. 가입 후 에디터 역할과 기능 권한을 부여해야 어드민에 접근할 수 있습니다."
      >
        <button
          type="button"
          onClick={() => setIsWhitelistModalOpen(true)}
          className="admin-btn admin-btn-primary"
        >
          <ListChecks className="h-4 w-4" aria-hidden />
          화이트리스트 관리
        </button>
      </AdminPageHead>
      <AdminToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        placeholder="이름·이메일 검색"
        filters={[
          { value: "전체", label: "전체" },
          { value: "관리자", label: "관리자" },
          { value: "에디터", label: "에디터" },
          { value: "일반 (권한 없음)", label: "일반 (권한 없음)" },
        ]}
        filter={list.filter}
        onFilterChange={list.setFilter}
        total={list.filtered.length}
        selectedCount={selectedIds.size}
        onDeleteSelected={() => {
          const ids = [...selectedIds].filter((id) => {
            const user = users.find((u) => u.id === id);
            return user !== undefined && !isUnselectable(user);
          });
          if (ids.length === 0) return;
          setDeleteError(null);
          setDeleteTarget({ ids, name: `선택한 ${ids.length}개 계정` });
        }}
      />

      <AdminPanel>
        {list.pageRows.length === 0 ? (
          <AdminEmpty message="등록된 유저가 없습니다" searching={list.isFiltered} hint="화이트리스트에 등록된 이메일로 가입한 유저가 여기에 표시됩니다." />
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
                    disabled={selectablePageRows.length === 0}
                    ariaLabel="현재 페이지 전체 선택"
                    className="h-6 w-6 cursor-pointer accent-miku-400"
                  />
                </th>
                <th>유저</th>
                <th>권한</th>
                <th className="text-right">관리</th>
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((user) => (
                <tr key={user.id} data-selected={selectedIds.has(user.id)}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(user.id)}
                      onChange={() => handleSelectOne(user.id)}
                      disabled={isUnselectable(user)}
                      aria-label={
                        isUnselectable(user)
                          ? `${user.name ?? user.email ?? "유저"} 선택 불가 (${user.id === currentUserId ? "본인" : "관리자"})`
                          : `${user.name ?? user.email ?? "유저"} 선택`
                      }
                      className="h-6 w-6 cursor-pointer accent-miku-400 disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </td>
                  <td>
                    <div className="flex items-center gap-3">
                      <UserAvatar user={user} />
                      <div className="min-w-0">
                        <b className="block truncate font-bold">{user.name ?? "—"}</b>
                        <span className="block truncate text-[13px] text-[var(--muted)]">
                          {user.email ?? "—"}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <RoleBadge role={user.role} />
                    {user.role === "STAFF" && (
                      <span className="mt-1 block text-[12.5px] text-[var(--muted)]">
                        {(user.permissions ?? []).length > 0
                          ? ADMIN_PERMISSIONS.filter((permission) =>
                              (user.permissions ?? []).includes(permission),
                            )
                              .map((permission) => PERMISSION_LABELS[permission])
                              .join(" · ")
                          : "권한 없음"}
                      </span>
                    )}
                  </td>
                  <td>
                    <AdminRowActions
                      itemName={user.name ?? user.email ?? "유저"}
                      editLabel="권한 수정"
                      onEdit={() => openRoleModal(user)}
                      onDelete={
                        canDeleteUser(user)
                          ? () => {
                              setDeleteError(null);
                              setDeleteTarget({
                                ids: [user.id],
                                name: user.name ?? user.email ?? "유저",
                              });
                            }
                          : undefined
                      }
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
              disabled: selectablePageRows.length === 0,
              label: "현재 페이지 전체 선택",
            }}
            items={list.pageRows.map((user) => {
              const permissionLabels = ADMIN_PERMISSIONS.filter((permission) =>
                (user.permissions ?? []).includes(permission),
              ).map((permission) => PERMISSION_LABELS[permission]);
              const permissionSummary =
                user.role === "ADMIN"
                  ? "전체 권한"
                  : user.role === "STAFF"
                    ? permissionLabels.length > 0
                      ? permissionLabels.join(" · ")
                      : "권한 없음"
                    : null;
              return {
                key: user.id,
                itemName: user.name ?? user.email ?? "유저",
                media: <UserAvatar user={user} />,
                title: user.name ?? user.email ?? "—",
                meta: (
                  <>
                    <RoleBadge role={user.role} />
                    {user.email && (
                      <span className="min-w-0 truncate">{user.email}</span>
                    )}
                  </>
                ),
                meta2: permissionSummary ? (
                  <span className="min-w-0 truncate">{permissionSummary}</span>
                ) : (
                  <span>권한 없음</span>
                ),
                checked: selectedIds.has(user.id),
                onCheck: () => handleSelectOne(user.id),
                checkDisabled: isUnselectable(user),
                checkLabel: isUnselectable(user)
                  ? `${user.name ?? user.email ?? "유저"} 선택 불가 (${user.id === currentUserId ? "본인" : "관리자"})`
                  : `${user.name ?? user.email ?? "유저"} 선택`,
                onEdit: () => openRoleModal(user),
                editLabel: "권한 수정",
                onDelete: canDeleteUser(user)
                  ? () => {
                      setDeleteError(null);
                      setDeleteTarget({
                        ids: [user.id],
                        name: user.name ?? user.email ?? "유저",
                      });
                    }
                  : undefined,
                details: [
                  { label: "이메일", value: user.email ?? "—" },
                  { label: "역할", value: roleLabel(user.role) },
                  { label: "권한", value: permissionSummary ?? "권한 없음" },
                ],
              };
            })}
          />
          </>
        )}
      </AdminPanel>
      <AdminPager page={list.page} totalPages={list.totalPages} onPageChange={list.setPage} />

      <AdminFormModal
        open={isRoleModalOpen && currentUser !== null}
        title="권한 수정"
        description={
          currentUser
            ? `${currentUser.name ?? currentUser.email ?? "유저"} 님의 역할과 기능 권한을 선택하세요. 변경은 재로그인 없이 바로 반영됩니다.`
            : undefined
        }
        onClose={closeRoleModal}
      >
        <div className="mt-4 space-y-2">
          {["USER", "STAFF", "ADMIN"].map((role) => {
            const isSelf = currentUser?.id === currentUserId;
            const disabled =
              (isSelf && role !== "ADMIN") ||
              (currentUserRole !== "ADMIN" && role === "ADMIN");
            return (
            <label
              key={role}
              className={`flex items-center justify-between rounded-[11px] border-[1.5px] px-[15px] py-[13px] transition-colors ${
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              } ${
                selectedRole === role
                  ? "border-miku-400 bg-[var(--mint-chip)]"
                  : "border-[var(--line)] hover:border-[var(--border-hover)]"
              }`}
            >
              <span className="flex items-center gap-3">
                <input
                  type="radio"
                  name="role"
                  value={role}
                  checked={selectedRole === role}
                  disabled={disabled}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="h-5 w-5 cursor-pointer accent-miku-400"
                />
                <span
                  className={`text-sm font-semibold ${
                    selectedRole === role ? "text-[var(--ink)]" : "text-[var(--muted)]"
                  }`}
                >
                  {roleLabel(role)}
                </span>
              </span>
              <RoleBadge role={role} />
            </label>
            );
          })}
        </div>
        {currentUser?.id === currentUserId && (
          <p className="mt-2 text-[12.5px] text-[var(--muted)]">
            본인 역할은 강등할 수 없습니다.
          </p>
        )}
        {selectedRole === "STAFF" && (
          <div className="mt-5">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-sm text-[var(--ink)]">기능 권한</b>
              <span className="text-[12.5px] text-[var(--muted)]">
                하나도 선택하지 않으면 어드민에 들어갈 수 없습니다. 전체 프리셋에는 유저 관리 권한도 포함됩니다.
              </span>
              <span className="ml-auto flex gap-1.5">
                {PERMISSION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSelectedPermissions(preset.permissions)}
                    className="admin-small-btn"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedPermissions([])}
                  className="admin-small-btn"
                >
                  비우기
                </button>
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {ADMIN_PERMISSIONS.map((permission) => {
                const checked = selectedPermissions.includes(permission);
                return (
                  <label
                    key={permission}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-[11px] border-[1.5px] px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      checked
                        ? "border-miku-400 bg-[var(--mint-chip)] text-[var(--ink)]"
                        : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--border-hover)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedPermissions((prev) =>
                          e.target.checked
                            ? [...prev, permission]
                            : prev.filter((item) => item !== permission),
                        )
                      }
                      className="h-5 w-5 cursor-pointer accent-miku-400"
                    />
                    {PERMISSION_LABELS[permission]}
                  </label>
                );
              })}
            </div>
          </div>
        )}
        {selectedRole === "ADMIN" && (
          <p className="mt-3 text-[12.5px] text-[var(--muted)]">
            관리자는 모든 기능을 사용할 수 있습니다.
          </p>
        )}
        <AdminError error={roleError} />
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={closeRoleModal} className="admin-btn">
            취소
          </button>
          <button
            type="button"
            onClick={handleRoleUpdate}
            disabled={loading}
            className="admin-btn admin-btn-primary"
          >
            {loading ? "저장 중..." : "저장"}
          </button>
        </div>
      </AdminFormModal>

      <AdminFormModal
        open={isWhitelistModalOpen}
        title="화이트리스트 관리"
        description="등록된 이메일만 신규 가입할 수 있습니다. 가입 후 역할과 기능 권한을 따로 부여해야 어드민에 접근할 수 있습니다."
        onClose={() => setIsWhitelistModalOpen(false)}
        wide
      >
        <WhitelistManagementClient initialWhitelist={initialWhitelist} />
      </AdminFormModal>

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="유저 삭제"
        targetName={deleteTarget?.name}
        description="삭제하시겠습니까? 삭제한 계정은 되돌릴 수 없으며, 다시 가입하려면 화이트리스트에 등록된 이메일이어야 합니다."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
