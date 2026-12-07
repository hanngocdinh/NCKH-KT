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

  const connectionBadge = (() => {
    if (streamState === "error") {
      return {
        dot: "bg-red-400",
        label: "MẤT KẾT NỐI SSE",
        pulse: false,
      };
    }
    if (streamState === "connected" && isStale) {
      return {
        dot: "bg-amber-400",
        label: "SSE · CHỜ MẪU MỚI",
        pulse: false,
      };
    }
    if (streamState === "connected") {
      return {
        dot: "bg-emerald-400",
        label: "TRỰC TUYẾN · SSE",
        pulse: true,
      };
    }
    return {
      dot: "bg-obs-secondary",
      label: "ĐANG KẾT NỐI...",
      pulse: false,
    };
  })();

  return (
    <header className="sticky top-0 z-30 border-b border-obs-border bg-obs-bg">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-obs-md border border-obs-border bg-obs-surface text-obs-accent">
            <Waves className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-obs-primary sm:text-lg">
              Giám sát Mực nước
            </h1>
            <p className="hidden text-xs text-obs-secondary sm:block">
              Quan trắc cảm biến, cảnh báo ngưỡng &amp; dự báo AI thời gian thực
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {customMode ? (
            <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
              <label htmlFor="custom-device-input" className="sr-only">
                Nhập mã thiết bị
              </label>
              <input
                id="custom-device-input"
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Nhập mã trạm..."
                autoFocus
                className="h-10 w-44 rounded-obs-md border border-obs-border bg-obs-surface px-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
              />
              <button
                type="submit"
                className="h-10 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90"
              >
                Chọn
              </button>
              <button
                type="button"
                onClick={() => setCustomMode(false)}
                className="h-10 rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs font-medium text-obs-secondary transition-colors hover:bg-obs-elevated hover:text-obs-primary"
              >
                Huỷ
              </button>
            </form>
          ) : (
            <div ref={menuRef} className="relative flex items-center">
              <button
                type="button"
                aria-label="Chọn trạm quan trắc"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                className="inline-flex h-10 items-center gap-2.5 rounded-obs-md border border-obs-border bg-obs-surface px-3.5 font-mono text-xs font-medium text-obs-primary transition-colors hover:bg-obs-elevated"
              >
                <span>{deviceId}</span>
                <ChevronDown
                  className={`h-4 w-4 text-obs-secondary transition-transform ${
                    menuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="listbox"
                  aria-label="Danh sách trạm"
                  className="absolute top-11 left-0 z-40 min-w-56 rounded-obs-lg border border-obs-border bg-obs-surface p-1.5 shadow-xl"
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
                        className={`flex w-full items-center justify-between gap-2 rounded-obs-sm px-2.5 py-2 text-left font-mono text-xs transition-colors ${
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
                    className="flex w-full items-center gap-2 rounded-obs-sm px-2.5 py-2 text-left text-xs font-medium text-obs-accent hover:bg-obs-elevated"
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
            className="inline-flex h-10 items-center gap-2 rounded-obs-md border border-obs-border bg-obs-surface px-3 font-mono text-[11px] tracking-wider text-obs-primary"
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              {connectionBadge.pulse && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${connectionBadge.dot}`} />
            </span>
            <span>{connectionBadge.label}</span>
          </div>

          <button
            type="button"
            aria-label="Làm mới dữ liệu ngay"
            title="Làm mới dữ liệu ngay"
            onClick={onRefresh}
            className="flex h-10 w-10 items-center justify-center rounded-obs-md border border-obs-border bg-obs-surface text-obs-secondary transition-colors hover:bg-obs-elevated hover:text-obs-primary"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin text-obs-accent" : ""}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            aria-label={theme === "dark" ? "Chuyển giao diện sáng" : "Chuyển giao diện Obsidian tối"}
            title={theme === "dark" ? "Chuyển giao diện sáng" : "Chuyển giao diện Obsidian tối"}
            onClick={onToggleTheme}
            className="flex h-10 w-10 items-center justify-center rounded-obs-md border border-obs-border bg-obs-surface text-obs-secondary transition-colors hover:bg-obs-elevated hover:text-obs-primary"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Primary screen action reserved for Tertiary (#A78BFA) */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="relative inline-flex h-10 items-center gap-2 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cài đặt</span>
            {!hasAuthKey && (
              <span
                className="h-2 w-2 rounded-full bg-obs-on-accent"
                title="Chưa nhập khoá API"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
