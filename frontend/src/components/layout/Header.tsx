import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  ChevronDown,
  House,
  LogIn,
  LogOut,
  Map as MapIcon,
  Plus,
  RefreshCw,
  Settings,
  UserRound,
  Waves,
} from "lucide-react";
import type { StreamState } from "../../api/hooks";
import type { StationSummary } from "../../api/types";
import type { AuthUser } from "../../lib/userAuth";

export type AppView = "welcome" | "map" | "station";

interface HeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  deviceId: string;
  stations: StationSummary[];
  stationNames?: Record<string, string>;
  onSelectDevice: (id: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  streamState: StreamState;
  isStale: boolean;
  hasData: boolean;
  hasAuthKey: boolean;
  currentUser: AuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
}

function getConnectionBadge(streamState: StreamState, isStale: boolean, hasData: boolean) {
  if (streamState === "error") {
    return { dot: "bg-red-500", label: "Kết nối gián đoạn", pulse: false };
  }
  if (streamState === "connected" && isStale) {
    return { dot: "bg-amber-500", label: "Chờ số đo mới", pulse: false };
  }
  if (streamState === "connected" && !hasData) {
    return { dot: "bg-amber-500", label: "Đã kết nối, chờ số đo", pulse: false };
  }
  if (streamState === "connected") {
    return { dot: "bg-emerald-500", label: "Đang nhận dữ liệu", pulse: true };
  }
  if (streamState === "idle") {
    return { dot: "bg-obs-secondary", label: "Cần đăng nhập", pulse: false };
  }
  return { dot: "bg-obs-secondary", label: "Đang kết nối...", pulse: false };
}

export function Header({
  activeView,
  onChangeView,
  deviceId,
  stations,
  stationNames = {},
  onSelectDevice,
  onRefresh,
  isRefreshing,
  streamState,
  isStale,
  hasData,
  hasAuthKey,
  currentUser,
  onOpenAuth,
  onLogout,
  onOpenSettings,
}: HeaderProps) {
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  const options = stations.some((s) => s.device_id === deviceId)
    ? stations
    : [{ device_id: deviceId, last_seen_at: null }, ...stations];

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (trimmed) {
      onSelectDevice(trimmed);
      setCustomInput("");
      setCustomMode(false);
    }
  };

  const badge = getConnectionBadge(streamState, isStale, hasData);
  const activeDisplayLabel = stationNames[deviceId]
    ? `${stationNames[deviceId]} (${deviceId})`
    : deviceId;

  const isAdmin = currentUser?.role === "admin";

  return (
    <header className="sticky top-0 z-30 border-b border-obs-border bg-obs-surface/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 w-full items-center justify-between gap-2 px-3 sm:px-5 xl:grid xl:grid-cols-[1fr_auto_1fr] xl:px-6">
        {/* Left: Brand */}
        <div className="flex min-w-0 shrink-0 items-center justify-self-start">
          <button
            type="button"
            onClick={() => onChangeView("welcome")}
            className="flex items-center gap-2 rounded-obs-md py-1 pr-1.5 text-left transition-opacity hover:opacity-85"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-obs-md bg-obs-accent-subtle text-obs-accent">
              <Waves className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 className="hidden whitespace-nowrap text-sm font-bold tracking-tight text-obs-primary md:block sm:text-[15px]">
              Theo dõi mực nước
            </h1>
          </button>
        </div>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Điều hướng chính"
          className="inline-flex h-9 shrink-0 items-center justify-self-center rounded-obs-md border border-obs-border bg-obs-bg p-0.5"
        >
          <button
            type="button"
            aria-current={activeView === "welcome" ? "page" : undefined}
            onClick={() => onChangeView("welcome")}
            className={`inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 text-xs font-semibold transition-colors ${
              activeView === "welcome"
                ? "bg-obs-surface text-obs-accent shadow-2xs"
                : "text-obs-secondary hover:text-obs-primary"
            }`}
          >
            <House className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Giới thiệu</span>
          </button>
          <button
            type="button"
            aria-current={activeView === "map" ? "page" : undefined}
            onClick={() => onChangeView("map")}
            className={`inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 text-xs font-semibold transition-colors ${
              activeView === "map"
                ? "bg-obs-surface text-obs-accent shadow-2xs"
                : "text-obs-secondary hover:text-obs-primary"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Bản đồ</span>
          </button>
          <button
            type="button"
            aria-current={activeView === "station" ? "page" : undefined}
            onClick={() => onChangeView("station")}
            className={`inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 text-xs font-semibold transition-colors ${
              activeView === "station"
                ? "bg-obs-surface text-obs-accent shadow-2xs"
                : "text-obs-secondary hover:text-obs-primary"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Chi tiết trạm</span>
          </button>
        </nav>

        {/* Right: Station Selector, Connection Status, Refresh, Settings */}
        <div className="flex shrink-0 items-center justify-end gap-2 justify-self-end">
          {customMode ? (
            <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5">
              <label htmlFor="custom-device-input" className="sr-only">
                Nhập mã thiết bị
              </label>
              <input
                id="custom-device-input"
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Mã trạm..."
                autoFocus
                className="h-9 w-36 rounded-obs-md border border-obs-border bg-obs-bg px-2.5 font-mono text-xs text-obs-primary focus:border-obs-accent sm:w-44"
              />
              <button
                type="submit"
                className="h-9 whitespace-nowrap rounded-obs-md bg-obs-accent px-3 text-xs font-semibold text-obs-on-accent hover:opacity-90"
              >
                Chọn
              </button>
              <button
                type="button"
                onClick={() => setCustomMode(false)}
                className="h-9 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-surface px-2.5 text-xs text-obs-secondary hover:text-obs-primary"
              >
                Huỷ
              </button>
            </form>
          ) : (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="Chọn trạm quan trắc"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs font-medium text-obs-primary transition-colors hover:border-obs-accent/50 hover:bg-obs-elevated/70"
              >
                <span className="max-w-28 truncate sm:max-w-44">
                  {activeDisplayLabel}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-obs-secondary transition-transform ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="listbox"
                  aria-label="Danh sách trạm"
                  className="absolute top-10 right-0 z-40 min-w-52 rounded-obs-md border border-obs-border bg-obs-surface p-1 shadow-xl"
                >
                  {options.map((station) => {
                    const selected = station.device_id === deviceId;
                    return (
                      <button
                        key={station.device_id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onSelectDevice(station.device_id);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-obs-sm px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                          selected
                            ? "bg-obs-accent-subtle font-semibold text-obs-accent"
                            : "text-obs-primary hover:bg-obs-bg"
                        }`}
                      >
                        <span className="truncate">
                          {stationNames[station.device_id]
                            ? `${stationNames[station.device_id]} (${station.device_id})`
                            : station.device_id}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-obs-border" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setCustomMode(true);
                    }}
                    className="flex w-full items-center gap-1.5 rounded-obs-sm px-2.5 py-1.5 text-left text-xs font-medium text-obs-accent hover:bg-obs-bg"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Nhập mã trạm khác...</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div
            role="status"
            aria-live="polite"
            aria-label={badge.label}
            title={badge.label}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-bg px-2.5 text-xs font-medium text-obs-primary"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {badge.pulse && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${badge.dot}`} />
            </span>
            <span className="hidden xl:inline">{badge.label}</span>
          </div>

          <button
            type="button"
            aria-label="Làm mới dữ liệu ngay"
            title="Làm mới dữ liệu ngay"
            onClick={onRefresh}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-obs-md border border-obs-border bg-obs-bg text-obs-secondary transition-colors hover:border-obs-accent/50 hover:text-obs-primary"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-obs-accent" : ""}`}
              aria-hidden="true"
            />
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-bg px-3 text-xs font-semibold text-obs-primary transition-colors hover:border-obs-accent hover:text-obs-accent"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Cài đặt</span>
              {!hasAuthKey && (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-obs-accent"
                  title="Chưa nhập khoá API"
                />
              )}
            </button>
          )}

          {currentUser ? (
            <div className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-obs-md border border-obs-border bg-obs-bg pl-2.5 pr-1 text-xs">
              <UserRound className="h-3.5 w-3.5 shrink-0 text-obs-accent" aria-hidden="true" />
              <span className="hidden max-w-24 truncate font-semibold text-obs-primary sm:inline">
                {currentUser.display_name || currentUser.username}
              </span>
              {isAdmin && (
                <span className="hidden rounded bg-obs-accent-subtle px-1.5 py-0.5 text-[10px] font-bold text-obs-accent md:inline">
                  Admin
                </span>
              )}
              <button
                type="button"
                onClick={onLogout}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-obs-secondary transition-colors hover:bg-obs-surface hover:text-red-600"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-obs-md bg-obs-accent px-3.5 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Đăng nhập</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
