import { useEffect, useState } from "react";
import { KeyRound, LogIn, X } from "lucide-react";
import { loginAccount, type StoredUserSession } from "../../lib/userAuth";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (session: StoredUserSession) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setSubmitting(true);
    try {
      const session = await loginAccount(username, password);
      setPassword("");
      onSuccess(session);
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : "Sai tên đăng nhập hoặc mật khẩu.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Đăng nhập"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-obs-lg border border-obs-border bg-obs-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-obs-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-obs-sm bg-obs-accent-subtle text-obs-accent">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-bold text-obs-primary">Đăng nhập</h2>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại đăng nhập"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-bg text-obs-secondary hover:border-obs-accent hover:text-obs-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleLogin} className="space-y-4 p-5">
          {errorText && (
            <p className="rounded-obs-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorText}
            </p>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="obs-label">Tên đăng nhập</span>
            <input
              type="text"
              required
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nhập tên đăng nhập..."
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-sm text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="obs-label">Mật khẩu</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu..."
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-sm text-obs-primary focus:border-obs-accent"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Đang xác thực..." : "Đăng nhập"}
          </button>
        </form>
      </div>
    </div>
  );
}
