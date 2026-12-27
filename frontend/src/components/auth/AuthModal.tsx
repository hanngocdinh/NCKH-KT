import { useEffect, useState } from "react";
import { Eye, EyeOff, Lock, LogIn, UserRound, Waves, X } from "lucide-react";
import { loginAccount, type StoredUserSession } from "../../lib/userAuth";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (session: StoredUserSession) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      setShowPassword(false);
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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
    >
      <div className="animate-station-enter w-full max-w-[400px] overflow-hidden rounded-2xl border border-obs-border bg-obs-surface shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-obs-border px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
              <Waves className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight text-obs-primary">
                Đăng nhập hệ thống
              </h2>
              <p className="mt-0.5 text-xs text-obs-secondary">
                Theo dõi mực nước &amp; bản đồ cảnh báo ngập sớm
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại đăng nhập"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-bg text-obs-secondary transition-colors hover:border-obs-accent hover:text-obs-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleLogin} className="space-y-4 p-6">
          {errorText && (
            <p className="rounded-obs-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {errorText}
            </p>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="obs-label">Tên đăng nhập</span>
            <div className="relative">
              <UserRound
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-obs-secondary"
                aria-hidden="true"
              />
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên tài khoản của bạn"
                className="h-11 w-full rounded-obs-md border border-obs-border bg-obs-bg pr-3 pl-9 text-sm text-obs-primary transition-colors placeholder:text-obs-secondary/75 focus:border-obs-accent focus:bg-obs-surface"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="obs-label">Mật khẩu</span>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-obs-secondary"
                aria-hidden="true"
              />
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                className="h-11 w-full rounded-obs-md border border-obs-border bg-obs-bg pr-10 pl-9 text-sm text-obs-primary transition-colors placeholder:text-obs-secondary/75 focus:border-obs-accent focus:bg-obs-surface"
              />
              <button
                type="button"
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-obs-sm text-obs-secondary transition-colors hover:bg-obs-elevated hover:text-obs-primary"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-obs-md bg-obs-accent px-4 text-sm font-semibold text-obs-on-accent shadow-[0_4px_14px_rgba(8,102,255,0.24)] transition-all duration-200 hover:opacity-95 active:scale-[0.99] disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
      </div>
    </div>
  );
}
