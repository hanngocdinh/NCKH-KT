import type { MapStationItem, StationSummary } from "../../api/types";
import {
  formatRelativeSeconds,
  formatStationDisplayName,
  formatVnDateTime,
} from "../../lib/format";
import { getStationMapZoneStatus } from "../../lib/operatorStatus";
import { useNowMs } from "../../lib/useNowMs";

const DEFAULT_STATION_ONLINE_SECONDS = 20;

interface StationsTabProps {
  stations: StationSummary[];
  mapStations?: MapStationItem[];
  stationNames?: Record<string, string>;
  selectedDeviceId: string;
  liveMaxAgeSeconds?: number;
  isAdmin?: boolean;
  onManageStations?: (deviceId?: string) => void;
  onSelect: (deviceId: string) => void;
}

export function StationsTab({
  stations,
  mapStations = [],
  stationNames = {},
  selectedDeviceId,
  liveMaxAgeSeconds = DEFAULT_STATION_ONLINE_SECONDS,
  isAdmin = false,
  onManageStations,
  onSelect,
}: StationsTabProps) {
  const nowMs = useNowMs();
  const onlineThresholdMs = Math.max(liveMaxAgeSeconds, 1) * 1000;
  const mapStationById = new Map(mapStations.map((item) => [item.device_id, item]));

  if (stations.length === 0) {
    return (
      <div className="rounded-obs-lg border border-dashed border-obs-border p-8 text-center text-xs text-obs-secondary">
        Chưa có trạm nào được cấu hình trong hệ thống.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isAdmin && onManageStations && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-obs-md border border-obs-border bg-obs-bg px-3.5 py-2.5">
          <p className="text-xs text-obs-secondary">
            Quản lý danh sách trạm, thêm mới hoặc cập nhật mã kết nối với thiết bị cảm biến.
          </p>
          <button
            type="button"
            onClick={() => onManageStations(selectedDeviceId)}
            className="inline-flex h-8 shrink-0 items-center rounded-obs-sm bg-obs-accent px-3 text-xs font-semibold text-obs-on-accent hover:opacity-90"
          >
            Quản lý trạm
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stations.map((station) => {
          const isSelected = station.device_id === selectedDeviceId;
          const detail = mapStationById.get(station.device_id);
          const rawLatest = detail?.current_inference ?? detail?.last_received ?? null;
          const packetTs = rawLatest?.timestamp ? Date.parse(rawLatest.timestamp) : NaN;
          const packetStale =
            Boolean(rawLatest?.stale) ||
            (Number.isFinite(packetTs) && nowMs - packetTs > onlineThresholdMs);
          const evaluatedLatest =
            rawLatest && packetStale && !rawLatest.stale
              ? { ...rawLatest, stale: true }
              : rawLatest;

          const zone = detail
            ? getStationMapZoneStatus(evaluatedLatest, detail.active_alert_episode, {
                offline: detail.device_liveness?.online === false,
              })
            : null;

          const lastTimeIso = rawLatest?.timestamp ?? station.last_seen_at;
          const lastMs = lastTimeIso ? Date.parse(lastTimeIso) : NaN;
          const fallbackOnline =
            Number.isFinite(lastMs) && nowMs - lastMs <= onlineThresholdMs;

          const badgeLabel = zone
            ? zone.label
            : fallbackOnline
              ? "Đang cập nhật"
              : "Chờ dữ liệu";
          const badgeStyle = zone
            ? zone.visualState === "danger"
              ? "bg-red-50 text-red-700"
              : zone.visualState === "warning"
                ? "bg-amber-50 text-amber-700"
                : zone.visualState === "normal"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-obs-elevated text-obs-secondary"
            : fallbackOnline
              ? "bg-emerald-50 text-emerald-700"
              : "bg-obs-elevated text-obs-secondary";
          const dotStyle = zone
            ? zone.palette.dotClass
            : fallbackOnline
              ? "bg-emerald-500"
              : "bg-slate-400";
          const isSim = detail?.source_type === "simulated";

          return (
            <button
              key={station.device_id}
              type="button"
              onClick={() => onSelect(station.device_id)}
              className={`flex flex-col justify-between rounded-obs-lg border p-5 text-left transition-colors ${
                isSelected
                  ? "border-obs-accent bg-obs-accent-subtle"
                  : "border-obs-border bg-obs-bg hover:border-obs-accent"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotStyle}`}
                      aria-hidden="true"
                    />
                    <span className="truncate text-sm font-bold text-obs-primary">
                      {formatStationDisplayName(
                        station.device_id,
                        stationNames[station.device_id],
                      )}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-4.5">
                    <code className="rounded bg-obs-elevated px-1.5 py-0.5 font-mono text-[11px] font-semibold text-obs-primary">
                      {station.device_id}
                    </code>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        isSim
                          ? "bg-obs-accent-subtle text-obs-accent"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {isSim ? "Mô phỏng" : "Thực"}
                    </span>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-obs-sm px-2 py-0.5 text-[11px] font-medium ${badgeStyle}`}
                >
                  {badgeLabel}
                </span>
              </div>

              <div className="mt-4 text-xs text-obs-secondary">
                <div>
                  Gần nhất:{" "}
                  <span className="font-medium text-obs-primary">
                    {formatRelativeSeconds(lastTimeIso, nowMs)}
                  </span>
                </div>
                {lastTimeIso && (
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums">
                    {formatVnDateTime(lastTimeIso)}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
