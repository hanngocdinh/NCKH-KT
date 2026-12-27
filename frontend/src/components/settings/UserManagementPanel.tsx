import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, Trash2, UserPlus, Users, X } from "lucide-react";
import {
  createUserAccount,
  deleteUserAccount,
  listUserAccounts,
  updateUserAccount,
  type AuthUser,
} from "../../lib/userAuth";
import { SelectField } from "../ui/SelectField";

interface UserManagementPanelProps {
  authToken: string | null;
  currentUserId: number | null;
}

const ROLE_OPTIONS: ReadonlyArray<{ value: "user" | "admin"; label: string }> = [
  { value: "user", label: "Người dùng" },
  { value: "admin", label: "Quản trị viên" },
];

export function UserManagementPanel({
  authToken,
  currentUserId,
}: UserManagementPanelProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create form
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"user" | "admin">("user");

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editRole, setEditRole] = useState<"user" | "admin">("user");
  const [editPassword, setEditPassword] = useState("");

  // Confirm delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadUsers = useCallback(async () => {
    if (!authToken) {
      setUsers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const items = await listUserAccounts(authToken);
      setUsers(items);
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể tải danh sách tài khoản.",
      });
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const created = await createUserAccount(authToken, {
        username: newUsername,
        display_name: newDisplayName,
        password: newPassword,
        role: newRole,
      });
      setUsers((prev) => [...prev, created]);
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      setNewRole("user");
      setFeedback({
        type: "ok",
        text: `Đã tạo tài khoản "${created.username}" (${created.role === "admin" ? "Quản trị viên" : "Người dùng"}).`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tạo tài khoản.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (u: AuthUser) => {
    setEditingId(u.id);
    setEditDisplayName(u.display_name);
    setEditRole(u.role);
    setEditPassword("");
    setConfirmDeleteId(null);
    setFeedback(null);
  };

  const handleSaveEdit = async (userId: number) => {
    if (!authToken) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const updated = await updateUserAccount(authToken, userId, {
        display_name: editDisplayName,
        role: editRole,
        password: editPassword || undefined,
      });
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      setEditingId(null);
      setEditPassword("");
      setFeedback({
        type: "ok",
        text: `Đã cập nhật tài khoản "${updated.username}".`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error ? err.message : "Không thể cập nhật tài khoản.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (u: AuthUser) => {
    if (!authToken) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await deleteUserAccount(authToken, u.id);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      setConfirmDeleteId(null);
      setFeedback({
        type: "ok",
        text: `Đã xoá tài khoản "${u.username}".`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể xoá tài khoản.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-obs-border pb-3">
        <h3 className="text-sm font-bold text-obs-primary">
          Quản lý tài khoản người dùng
        </h3>
        <p className="mt-0.5 text-xs text-obs-secondary">
          Thêm, chỉnh sửa vai trò / mật khẩu hoặc xoá tài khoản trong hệ thống
        </p>
      </div>

      {feedback && (
        <p
          className={`rounded-obs-md border px-3 py-2 text-xs ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Create New User Form */}
      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-obs-lg border border-obs-border bg-obs-bg p-4"
      >
        <div className="flex items-center gap-1.5 text-xs font-bold text-obs-primary">
          <UserPlus className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
          Tạo tài khoản mới
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="obs-label">Tên đăng nhập *</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={64}
              pattern="[A-Za-z0-9_.\-]+"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="vd: nguyenvana"
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="obs-label">Tên hiển thị</span>
            <input
              type="text"
              maxLength={80}
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="vd: Nguyễn Văn A"
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="obs-label">Mật khẩu *</span>
            <input
              type="password"
              required
              minLength={4}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Tối thiểu 4 ký tự..."
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="obs-label">Vai trò</span>
            <SelectField
              ariaLabel="Chọn vai trò tài khoản mới"
              value={newRole}
              onChange={(val) => setNewRole(val as "user" | "admin")}
              options={ROLE_OPTIONS}
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-9 items-center gap-1.5 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Thêm tài khoản
          </button>
        </div>
      </form>

      {/* Existing Users List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-obs-primary">
            <Users className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
            Danh sách tài khoản hiện có ({users.length})
          </span>
        </div>

        <div className="divide-y divide-obs-border overflow-hidden rounded-obs-lg border border-obs-border bg-obs-surface">
          {loading ? (
            <div className="px-4 py-4 text-xs text-obs-secondary">
              Đang tải danh sách tài khoản...
            </div>
          ) : users.length === 0 ? (
            <div className="px-4 py-4 text-xs text-obs-secondary">
              Chưa có tài khoản nào.
            </div>
          ) : (
            users.map((u) => {
              const isSelf = u.id === currentUserId;
              const isEditing = editingId === u.id;
              const isConfirmingDelete = confirmDeleteId === u.id;

              if (isEditing) {
                return (
                  <div key={u.id} className="space-y-2.5 bg-obs-bg/70 p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-obs-primary">
                        {u.username}
                      </span>
                      <span className="text-[11px] text-obs-secondary">
                        Đang chỉnh sửa
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={editDisplayName}
                        onChange={(e) => setEditDisplayName(e.target.value)}
                        placeholder="Tên hiển thị"
                        aria-label="Tên hiển thị"
                        className="h-9 rounded-obs-md border border-obs-border bg-obs-surface px-2.5 text-xs text-obs-primary"
                      />
                      <SelectField
                        ariaLabel="Vai trò"
                        value={editRole}
                        onChange={(val) => setEditRole(val as "user" | "admin")}
                        options={ROLE_OPTIONS}
                        className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-2.5 text-xs text-obs-primary"
                      />
                      <input
                        type="password"
                        minLength={4}
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Mật khẩu mới (để trống nếu giữ)"
                        aria-label="Mật khẩu mới"
                        className="h-9 rounded-obs-md border border-obs-border bg-obs-surface px-2.5 text-xs text-obs-primary"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex h-8 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 text-xs font-medium text-obs-secondary hover:text-obs-primary"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Huỷ
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSaveEdit(u.id)}
                        className="inline-flex h-8 items-center gap-1 rounded-obs-sm bg-obs-accent px-3 text-xs font-semibold text-obs-on-accent hover:opacity-90 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Lưu thay đổi
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-obs-primary">
                        {u.display_name || u.username}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          u.role === "admin"
                            ? "bg-obs-accent-subtle text-obs-accent"
                            : "bg-obs-elevated text-obs-secondary"
                        }`}
                      >
                        {u.role === "admin" ? "Quản trị viên" : "Người dùng"}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] font-medium text-emerald-700">
                          (Bạn)
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-obs-secondary">
                      @{u.username}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isConfirmingDelete ? (
                      <>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleDelete(u)}
                          className="inline-flex h-7 items-center rounded-obs-sm bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Xác nhận xoá
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex h-7 items-center rounded-obs-sm border border-obs-border bg-obs-bg px-2 text-[11px] text-obs-secondary hover:text-obs-primary"
                        >
                          Huỷ
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          aria-label={`Sửa tài khoản ${u.username}`}
                          className="inline-flex h-7 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-bg px-2.5 text-[11px] font-medium text-obs-primary hover:border-obs-accent hover:text-obs-accent"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          title={
                            isSelf
                              ? "Không thể tự xoá tài khoản đang đăng nhập"
                              : `Xoá tài khoản ${u.username}`
                          }
                          aria-label={`Xoá tài khoản ${u.username}`}
                          onClick={() => setConfirmDeleteId(u.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-bg px-2.5 text-[11px] font-medium text-obs-secondary hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          Xoá
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
