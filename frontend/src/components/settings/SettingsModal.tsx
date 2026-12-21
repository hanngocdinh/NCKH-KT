import { useEffect } from "react";
import {
  BellRing,
  Database,
  KeyRound,
  MapPin,
  MonitorCog,
  Sliders,
  Users,
  X,
} from "lucide-react";
import type { StreamState } from "../../api/hooks";
import type { MapStationItem, StationConfig, StoredAuth } from "../../api/types";
import type { UserPreferences } from "../../lib/preferences";
import { ThresholdTab } from "../tabs/ThresholdTab";
import { AuthSettingsPanel } from "./AuthSettingsPanel";
import { DisplaySettingsPanel } from "./DisplaySettingsPanel";
import { NotificationSettingsPanel } from "./NotificationSettingsPanel";
import { SessionSettingsPanel } from "./SessionSettingsPanel";
import { StationLocationPanel } from "./StationLocationPanel";
import { UserManagementPanel } from "./UserManagementPanel";

export type SettingsSection =
  | "thresholds"
  | "location"
  | "notifications"
  | "users"
  | "display"
  | "sessions"
  | "auth";

interface SettingsModalProps {
  open: boolean;
  canClose: boolean;
  section: SettingsSection;
  onChangeSection: (section: SettingsSection) => void;
  onClose: () => void;
  deviceId: string;
  stations: MapStationItem[];
  stationConfig: StationConfig | null | undefined;
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
  auth: StoredAuth | null;
  authToken: string | null;
  currentUserId: number | null;
  dashboardKeyConfigured: boolean;
  authErrorMessage?: string | null;
  onSaveAuth: (auth: StoredAuth | null) => void;
  streamState: StreamState;
}

const NAV_ITEMS: ReadonlyArray<{
  key: SettingsSection;
  label: string;
  Icon: typeof Sliders;
}> = [
  { key: "thresholds", label: "Ngưỡng cảnh báo", Icon: Sliders },
  { key: "location", label: "Vị trí trạm", Icon: MapPin },
  { key: "notifications", label: "Thông báo", Icon: BellRing },
  { key: "users", label: "Tài khoản", Icon: Users },
  { key: "display", label: "Hiển thị & Đồng bộ", Icon: MonitorCog },
  { key: "sessions", label: "Phiên đo & Dữ liệu", Icon: Database },
  { key: "auth", label: "Kết nối & Bảo mật", Icon: KeyRound },
];

export function SettingsModal({
  open,
  canClose,
  section,
  onChangeSection,
  onClose,
  deviceId,
  stations,
  stationConfig,
  preferences,
  onUpdatePreferences,
  auth,
  authToken,
  currentUserId,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 backdrop-blur-[1px] sm:p-5"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-obs-lg border border-obs-border bg-obs-surface shadow-2xl md:h-[640px]">
        <div className="flex items-center justify-between border-b border-obs-border px-5 py-3.5">
          <h2 className="text-sm font-bold text-obs-primary sm:text-base">
            Cài đặt hệ thống
          </h2>
          {canClose && (
            <button
              type="button"
              aria-label="Đóng cài đặt"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-elevated text-obs-secondary transition-colors hover:border-obs-accent hover:text-obs-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="Danh mục cài đặt"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-obs-border bg-obs-bg p-2.5 md:w-52 md:flex-col md:border-r md:border-b-0"
          >
            {NAV_ITEMS.map(({ key, label, Icon }) => {
              const active = section === key;
              const lockedOut = !canClose && key !== "auth";
              return (
                <button
                  key={key}
                  type="button"
                  disabled={lockedOut}
                  onClick={() => onChangeSection(key)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-obs-sm border px-3 py-2 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? "border-obs-accent bg-obs-surface text-obs-accent"
                      : "border-transparent text-obs-secondary hover:bg-obs-surface/60 hover:text-obs-primary"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {section === "thresholds" && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between border-b border-obs-border pb-2.5">
                  <h3 className="text-sm font-bold text-obs-primary">
                    Ngưỡng trạm{" "}
                    <span className="font-mono text-obs-accent">{deviceId}</span>
                  </h3>
                </div>
                <ThresholdTab
                  deviceId={deviceId}
                  config={stationConfig}
                  auth={auth}
                />
              </div>
            )}

            {section === "location" && (
              <StationLocationPanel
                deviceId={deviceId}
                stations={stations}
                auth={auth}
              />
            )}

            {section === "notifications" && (
              <NotificationSettingsPanel auth={auth} />
            )}

            {section === "users" && (
              <UserManagementPanel
                authToken={authToken}
                currentUserId={currentUserId}
              />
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
