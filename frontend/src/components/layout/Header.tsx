import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Waves,
} from "lucide-react";
import type { StreamState } from "../../api/hooks";
import type { StationSummary } from "../../api/types";

interface HeaderProps {
  deviceId: string;
  stations: StationSummary[];
  onSelectDevice: (id: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  streamState: StreamState;
  isStale: boolean;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  hasAuthKey: boolean;
  onOpenSettings: () => void;
}

function getConnectionBadge(streamState: StreamState, isStale: boolean) {
  if (streamState === "error") {
    return { dot: "bg-red-400", label: "MẤT KẾT NỐI", pulse: false };
  }
  if (streamState === "connected" && isStale) {
    return { dot: "bg-amber-400", label: "CHỜ MẪU", pulse: false };
  }
  if (streamState === "connected") {
    return { dot: "bg-emerald-400", label: "LIVE", pulse: true };
  }
  if (streamState === "idle") {
    return { dot: "bg-obs-secondary", label: "CHỜ KHOÁ", pulse: false };
  }
  return { dot: "bg-obs-secondary", label: "KẾT NỐI...", pulse: false };
}

export function Header({
  deviceId,
  stations,
  onSelectDevice,
  onRefresh,
  isRefreshing,
  streamState,
  isStale,
  theme,
  onToggleTheme,
  hasAuthKey,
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

  const badge = getConnectionBadge(streamState, isStale);

  return (
    <header className="sticky top-0 z-30 border-b border-obs-border bg-obs-bg/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-surface text-obs-accent">
            <Waves className="h-4 w-4" aria-hidden="true" />
          </div>
          <h1 className="text-sm font-bold tracking-tight text-obs-primary sm:text-base">
            Giám sát Mực nước
          </h1>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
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
                className="h-8 w-36 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 font-mono text-xs text-obs-primary focus:border-obs-accent sm:w-44"
              />
              <button
                type="submit"
                className="h-8 rounded-obs-sm bg-obs-accent px-3 text-xs font-semibold text-obs-on-accent hover:opacity-90"
              >
                Chọn
              </button>
              <button
                type="button"
                onClick={() => setCustomMode(false)}
                className="h-8 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 text-xs text-obs-secondary hover:text-obs-primary"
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
                className="inline-flex h-8 items-center gap-2 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 font-mono text-xs font-medium text-obs-primary transition-colors hover:bg-obs-elevated"
              >
                <span className="max-w-36 truncate sm:max-w-48">{deviceId}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-obs-secondary transition-transform ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="listbox"
                  aria-label="Danh sách trạm"
                  className="absolute top-9 right-0 z-40 min-w-52 rounded-obs-md border border-obs-border bg-obs-surface p-1 shadow-xl sm:left-0 sm:right-auto"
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
                            : "text-obs-primary hover:bg-obs-elevated"
                        }`}
                      >
                        <span className="truncate">{station.device_id}</span>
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
                    className="flex w-full items-center gap-1.5 rounded-obs-sm px-2.5 py-1.5 text-left text-xs font-medium text-obs-accent hover:bg-obs-elevated"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Nhập mã trạm khác...</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div
            role="status"
            aria-live="polite"
            className="inline-flex h-8 items-center gap-1.5 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 font-mono text-[11px] tracking-wider text-obs-primary"
          >
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              {badge.pulse && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              )}
              <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${badge.dot}`} />
            </span>
            <span>{badge.label}</span>
          </div>

          <button
            type="button"
            aria-label="Làm mới dữ liệu ngay"
            title="Làm mới dữ liệu ngay"
            onClick={onRefresh}
            className="flex h-8 w-8 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-surface text-obs-secondary transition-colors hover:bg-obs-elevated hover:text-obs-primary"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-obs-accent" : ""}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            aria-label={theme === "dark" ? "Chuyển giao diện sáng" : "Chuyển giao diện Obsidian tối"}
            title={theme === "dark" ? "Chuyển giao diện sáng" : "Chuyển giao diện Obsidian tối"}
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-surface text-obs-secondary transition-colors hover:bg-obs-elevated hover:text-obs-primary"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="relative inline-flex h-8 items-center gap-1.5 rounded-obs-sm bg-obs-accent px-3 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Cài đặt</span>
            {!hasAuthKey && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-obs-on-accent"
                title="Chưa nhập khoá API"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
