import { useEffect, useState } from "react";
import { Eye, EyeOff, ShieldAlert } from "lucide-react";
import type { StreamState } from "../../api/hooks";
import type { AuthKeyMode, StoredAuth } from "../../api/types";

interface AuthSettingsPanelProps {
  auth: StoredAuth | null;
  dashboardKeyConfigured: boolean;
  authErrorMessage?: string | null;
  onSaveAuth: (auth: StoredAuth | null) => void;
  streamState: StreamState;
}

const STREAM_STATUS_TEXT: Record<StreamState, string> = {
  idle: "Chờ xác thực",
  connected: "Đã kết nối",
  error: "Gián đoạn",
  connecting: "Đang kết nối",
};

const KEY_MODE_OPTIONS: ReadonlyArray<{
  mode: AuthKeyMode;
  header: string;
  desc: string;
}> = [
  {
    mode: "dashboard",
    header: "X-Dashboard-Key",
    desc: "Khoá riêng cho giao diện web",
  },
  {
    mode: "device",
    header: "X-Device-Key",
    desc: "Khoá quản trị hệ thống",
  },
];

export function AuthSettingsPanel({
  auth,
  dashboardKeyConfigured,
  authErrorMessage,
  onSaveAuth,
  streamState,
}: AuthSettingsPanelProps) {
  const defaultMode: AuthKeyMode =
    auth?.mode ?? (dashboardKeyConfigured ? "dashboard" : "device");
  const [authMode, setAuthMode] = useState<AuthKeyMode>(defaultMode);
  const [authKey, setAuthKey] = useState(auth?.key ?? "");
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setAuthMode(auth?.mode ?? (dashboardKeyConfigured ? "dashboard" : "device"));
    setAuthKey(auth?.key ?? "");
  }, [auth, dashboardKeyConfigured]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = authKey.trim();
    if (!trimmed) return;
    onSaveAuth({ mode: authMode, key: trimmed });
  };

  return (
    <div className="space-y-4">
      <div className="border-b border-obs-border pb-3">
        <h3 className="text-sm font-bold text-obs-primary">
          Kết nối &amp; Khoá truy cập API
        </h3>
        <p className="mt-0.5 text-xs text-obs-secondary">
          Endpoint: <code className="font-mono text-obs-primary">/api/v2</code> ·
          Luồng WebSocket:{" "}
          <span className="font-semibold text-obs-primary">
            {STREAM_STATUS_TEXT[streamState]}
          </span>
        </p>
      </div>

      {authErrorMessage && (
        <div className="flex items-start gap-2 rounded-obs-md border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-400">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{authErrorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <span className="obs-label mb-1.5 block">Loại khoá xác thực</span>
          <div className="grid grid-cols-2 gap-2.5 sm:max-w-md">
            {KEY_MODE_OPTIONS.map((item) => (
              <button
                key={item.mode}
                type="button"
                onClick={() => setAuthMode(item.mode)}
                className={`rounded-obs-md border px-3 py-2.5 text-left text-xs transition-colors ${
                  authMode === item.mode
                    ? "border-obs-accent bg-obs-accent-subtle text-obs-primary"
                    : "border-obs-border bg-obs-bg text-obs-secondary hover:text-obs-primary"
                }`}
              >
                <div className="font-mono font-bold text-obs-primary">
                  {item.header}
                </div>
                <div className="mt-0.5 text-[11px]">{item.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="sm:max-w-md">
          <label className="obs-label mb-1.5 block">Mã khoá API</label>
          <div className="relative">
            <input
              type={showKey ? "text" : "password"}
              value={authKey}
              onChange={(e) => setAuthKey(e.target.value)}
              placeholder={
                authMode === "dashboard"
                  ? "Nhập MINI_FLOOD_DASHBOARD_KEY..."
                  : "Nhập MINI_FLOOD_DEVICE_KEY..."
              }
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg pr-10 pl-3 font-mono text-sm text-obs-primary"
            />
            <button
              type="button"
              aria-label={showKey ? "Ẩn mã khoá" : "Hiện mã khoá"}
              onClick={() => setShowKey((prev) => !prev)}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-obs-secondary hover:text-obs-primary"
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!authKey.trim()}
            className="rounded-obs-md bg-obs-accent px-5 py-3 text-xs font-semibold text-obs-on-accent hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Lưu khoá &amp; kết nối
          </button>
          {auth && (
            <button
              type="button"
              onClick={() => {
                setAuthKey("");
                onSaveAuth(null);
              }}
              className="rounded-obs-md border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-400 hover:bg-red-500/20"
            >
              Xoá khoá đã lưu
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
