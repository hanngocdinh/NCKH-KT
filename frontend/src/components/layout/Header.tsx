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
  Waves,
} from "lucide-react";
import type { StreamState } from "../../api/hooks";
import type { StationSummary } from "../../api/types";
import { formatStationDisplayName } from "../../lib/format";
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

function getUserInitial(user: AuthUser): string {
  const source = (user.display_name || user.username || "U").trim();
  return source.charAt(0).toUpperCase();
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
  currentUser,
  onOpenAuth,
  onLogout,
  onOpenSettings,
}: HeaderProps) {
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [stationMenuOpen, setStationMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const stationMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!stationMenuOpen && !accountMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (stationMenuRef.current && !stationMenuRef.current.contains(target)) {
        setStationMenuOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setStationMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [stationMenuOpen, accountMenuOpen]);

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
  const activeDisplayLabel = formatStationDisplayName(
    deviceId,
    stationNames[deviceId],
  );

  const isAuthenticated = Boolean(currentUser);
  const isAdmin = currentUser?.role === "admin";
  const showStationControls = isAuthenticated && activeView !== "welcome";

  return (
    <header className="sticky top-0 z-30 border-b border-obs-border bg-obs-surface/95 backdrop-blur-xs">
      <div
        className={`mx-auto flex h-14 w-full items-center justify-between gap-3 px-3 sm:px-5 xl:px-6 ${
          isAuthenticated ? "xl:grid xl:grid-cols-[1fr_auto_1fr]" : "max-w-7xl"
        }`}
      >
        {/* Left: Brand */}
        <div className="flex min-w-0 shrink-0 items-center justify-self-start">
          <button
            type="button"
            onClick={() => onChangeView("welcome")}
            className="flex items-center gap-2.5 rounded-obs-md py-1 pr-1.5 text-left transition-opacity hover:opacity-85"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-obs-accent-subtle text-obs-accent">
              <Waves className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1
              className={`${
                isAuthenticated ? "hidden md:block" : "block"
              } whitespace-nowrap text-sm font-bold tracking-tight text-obs-primary sm:text-[15px]`}
            >
              Theo dõi mực nước
            </h1>
          </button>
        </div>

        {/* Center: Primary Navigation (chỉ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && (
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
        )}

        {/* Right: Gọn gàng với tối đa 2 cụm chính */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 justify-self-end">
          {showStationControls && (
            <>
              {customMode ? (
                <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5">
                  <label htmlFor="custom-device-input" className="sr-only">
                    Nhập mã điểm đo
                  </label>
                  <input
                    id="custom-device-input"
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Nhập tên hoặc mã..."
                    autoFocus
                    className="h-8 w-36 rounded-obs-md border border-obs-border bg-obs-bg px-2.5 text-xs text-obs-primary focus:border-obs-accent sm:w-44"
                  />
                  <button
                    type="submit"
                    className="h-8 whitespace-nowrap rounded-obs-md bg-obs-accent px-2.5 text-xs font-semibold text-obs-on-accent hover:opacity-90"
                  >
                    Chọn
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomMode(false)}
                    className="h-8 whitespace-nowrap rounded-obs-md px-2 text-xs text-obs-secondary hover:bg-obs-bg hover:text-obs-primary"
                  >
                    Huỷ
                  </button>
                </form>
              ) : (
                <div ref={stationMenuRef} className="relative">
                  <button
                    type="button"
                    aria-label={`Chọn điểm theo dõi · ${badge.label}`}
                    aria-expanded={stationMenuOpen}
                    title={`${activeDisplayLabel} · ${badge.label}`}
                    onClick={() => {
                      setStationMenuOpen((o) => !o);
                      setAccountMenuOpen(false);
                    }}
                    className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-bg px-2.5 text-xs font-semibold text-obs-primary transition-colors hover:border-obs-accent/50 hover:bg-obs-elevated/60"
                  >
                    <span
                      role="status"
                      aria-label={badge.label}
                      className="relative flex h-2 w-2 shrink-0"
                    >
                      {badge.pulse && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      )}
                      <span className={`relative inline-flex h-2 w-2 rounded-full ${badge.dot}`} />
                    </span>
                    <span className="max-w-28 truncate sm:max-w-40">
                      {activeDisplayLabel}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-obs-secondary transition-transform duration-200 ${
                        stationMenuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {stationMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Danh sách điểm theo dõi"
                      className="animate-station-enter absolute top-11 right-0 z-40 w-60 rounded-obs-lg border border-obs-border bg-obs-surface p-1.5 shadow-xl"
                    >
                      <div className="mb-1 flex items-center gap-2 rounded-obs-sm bg-obs-bg/80 px-2.5 py-1.5 text-[11px] text-obs-secondary">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${badge.dot}`} aria-hidden="true" />
                        <span className="truncate font-medium">{badge.label}</span>
                      </div>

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
                              setStationMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-obs-sm px-2.5 py-2 text-left text-xs transition-colors ${
                              selected
                                ? "bg-obs-accent-subtle font-semibold text-obs-accent"
                                : "text-obs-primary hover:bg-obs-bg"
                            }`}
                          >
                            <span className="truncate">
                              {formatStationDisplayName(
                                station.device_id,
                                stationNames[station.device_id],
                              )}
                            </span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                          </button>
                        );
                      })}
                      <div className="my-1 border-t border-obs-border" />
                      <button
                        type="button"
                        onClick={() => {
                          setStationMenuOpen(false);
                          setCustomMode(true);
                        }}
                        className="flex w-full items-center gap-1.5 rounded-obs-sm px-2.5 py-1.5 text-left text-xs font-medium text-obs-accent hover:bg-obs-bg"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Chọn điểm đo khác...</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                aria-label="Làm mới dữ liệu ngay"
                title="Làm mới dữ liệu"
                onClick={onRefresh}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-obs-md text-obs-secondary transition-colors hover:bg-obs-bg hover:text-obs-primary"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-obs-accent" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <span className="mx-0.5 hidden h-4 w-px bg-obs-border sm:block" aria-hidden="true" />
            </>
          )}

          {currentUser ? (
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                aria-label="Mở menu tài khoản"
                aria-expanded={accountMenuOpen}
                onClick={() => {
                  setAccountMenuOpen((o) => !o);
                  setStationMenuOpen(false);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-obs-border bg-obs-bg py-1 pr-2.5 pl-1 text-xs font-semibold text-obs-primary transition-colors hover:border-obs-accent/50 hover:bg-obs-elevated/60"
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-obs-accent text-[11px] font-bold text-obs-on-accent"
                >
                  {getUserInitial(currentUser)}
                </span>
                <span className="hidden max-w-28 truncate sm:inline">
                  {currentUser.display_name || currentUser.username}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-obs-secondary transition-transform duration-200 ${
                    accountMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Tuỳ chọn tài khoản"
                  className="animate-station-enter absolute top-11 right-0 z-40 w-56 rounded-obs-lg border border-obs-border bg-obs-surface p-1.5 shadow-xl"
                >
                  <div className="px-2.5 py-2">
                    <div className="truncate text-xs font-bold text-obs-primary">
                      {currentUser.display_name || currentUser.username}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-obs-secondary">
                      <span>{isAdmin ? "Quản trị viên hệ thống" : "Thành viên"}</span>
                    </div>
                  </div>

                  <div className="my-1 border-t border-obs-border" />

                  {isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onOpenSettings();
                      }}
                      className="flex w-full items-center gap-2 rounded-obs-sm px-2.5 py-2 text-left text-xs font-medium text-obs-primary transition-colors hover:bg-obs-bg"
                    >
                      <Settings className="h-3.5 w-3.5 text-obs-secondary" aria-hidden="true" />
                      <span>Cài đặt hệ thống</span>
                    </button>
                  )}

                  {!showStationControls && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onRefresh();
                      }}
                      className="flex w-full items-center gap-2 rounded-obs-sm px-2.5 py-2 text-left text-xs font-medium text-obs-primary transition-colors hover:bg-obs-bg"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 text-obs-secondary ${isRefreshing ? "animate-spin text-obs-accent" : ""}`}
                        aria-hidden="true"
                      />
                      <span>Làm mới dữ liệu</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-obs-border" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-obs-sm px-2.5 py-2 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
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
