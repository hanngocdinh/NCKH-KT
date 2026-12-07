import { useEffect } from "react";
import { Database, KeyRound, MonitorCog, Sliders, X } from "lucide-react";
import type { StreamState } from "../../api/hooks";
import type { StationConfig, StoredAuth } from "../../api/types";
import type { UserPreferences } from "../../lib/preferences";
import { ThresholdTab } from "../tabs/ThresholdTab";
import { AuthSettingsPanel } from "./AuthSettingsPanel";
import { DisplaySettingsPanel } from "./DisplaySettingsPanel";
import { SessionSettingsPanel } from "./SessionSettingsPanel";

export type SettingsSection = "thresholds" | "display" | "sessions" | "auth";

interface SettingsModalProps {
  open: boolean;
  canClose: boolean;
  section: SettingsSection;
  onChangeSection: (section: SettingsSection) => void;
  onClose: () => void;
  deviceId: string;
  stationConfig: StationConfig | null | undefined;
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
  auth: StoredAuth | null;
  dashboardKeyConfigured: boolean;
  authErrorMessage?: string | null;
  onSaveAuth: (auth: StoredAuth | null) => void;
  streamState: StreamState;
}

const NAV_ITEMS: ReadonlyArray<{
  key: SettingsSection;
  label: string;
  desc: string;
  Icon: typeof Sliders;
}> = [
  {
    key: "thresholds",
    label: "Ngưỡng cảnh báo",
    desc: "Mức tràn, vùng đệm & thử thông báo",
    Icon: Sliders,
  },
  {
    key: "display",
    label: "Giao diện & Đồng bộ",
    desc: "Chế độ Obsidian/Sáng, biểu đồ, âm báo",
    Icon: MonitorCog,
  },
  {
    key: "sessions",
    label: "Phiên đo & Dữ liệu",
    desc: "Gắn nhãn đợt đo & xuất CSV",
    Icon: Database,
  },
  {
    key: "auth",
    label: "Kết nối & Bảo mật",
    desc: "Khoá API & trạng thái máy chủ",
    Icon: KeyRound,
  },
];

export function SettingsModal({
  open,
  canClose,
  section,
  onChangeSection,
  onClose,
  deviceId,
  stationConfig,
  preferences,
  onUpdatePreferences,
  auth,
  dashboardKeyConfigured,
  authErrorMessage,
  onSaveAuth,
  streamState,
}: SettingsModalProps) {
  useEffect(() => {
    if (!open || !canClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, canClose, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt hệ thống"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-obs-lg border border-obs-border bg-obs-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-obs-border px-6 py-4">
          <div>
            <div className="obs-label">Hệ thống</div>
            <h2 className="mt-0.5 text-base font-bold text-obs-primary sm:text-lg">
              Cài đặt &amp; Cấu hình
            </h2>
          </div>
          {canClose && (
            <button
              type="button"
              aria-label="Đóng cài đặt"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-obs-md border border-obs-border bg-obs-elevated text-obs-secondary transition-colors hover:border-obs-accent hover:text-obs-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="Danh mục cài đặt"
            className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-obs-border bg-obs-bg p-3 md:w-64 md:flex-col md:border-r md:border-b-0"
          >
            {NAV_ITEMS.map(({ key, label, desc, Icon }) => {
              const active = section === key;
              const lockedOut = !canClose && key !== "auth";
              return (
                <button
                  key={key}
                  type="button"
                  disabled={lockedOut}
                  onClick={() => onChangeSection(key)}
                  className={`flex shrink-0 items-start gap-3 rounded-obs-md border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? "border-obs-accent bg-obs-surface text-obs-accent"
                      : "border-transparent text-obs-primary hover:bg-obs-surface/60"
                  }`}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold sm:text-sm">{label}</div>
                    <div className="hidden text-[11px] leading-snug text-obs-secondary md:block">
                      {desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {section === "thresholds" && (
              <div className="space-y-4">
                <div className="border-b border-obs-border pb-3">
                  <h3 className="text-sm font-bold text-obs-primary">
                    Ngưỡng cảnh báo cho trạm{" "}
                    <span className="font-mono text-obs-accent">{deviceId}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-obs-secondary">
                    Thay đổi có hiệu lực ngay với bộ đánh giá cảnh báo và Telegram/Email
                  </p>
                </div>
                <ThresholdTab
                  deviceId={deviceId}
                  config={stationConfig}
                  auth={auth}
                />
              </div>
            )}

            {section === "display" && (
              <DisplaySettingsPanel
                preferences={preferences}
                onUpdatePreferences={onUpdatePreferences}
              />
            )}

            {section === "sessions" && (
              <SessionSettingsPanel deviceId={deviceId} auth={auth} />
            )}

            {section === "auth" && (
              <AuthSettingsPanel
                auth={auth}
                dashboardKeyConfigured={dashboardKeyConfigured}
                authErrorMessage={authErrorMessage}
                onSaveAuth={onSaveAuth}
                streamState={streamState}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
