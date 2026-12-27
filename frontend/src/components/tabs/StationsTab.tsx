import { Radio } from "lucide-react";
import type { StationSummary } from "../../api/types";
import {
  formatRelativeSeconds,
  formatStationDisplayName,
  formatVnDateTime,
} from "../../lib/format";
import { useNowMs } from "../../lib/useNowMs";

const STATION_ONLINE_THRESHOLD_MS = 20_000;

interface StationsTabProps {
  stations: StationSummary[];
  stationNames?: Record<string, string>;
  selectedDeviceId: string;
  onSelect: (deviceId: string) => void;
}

export function StationsTab({
  stations,
  stationNames = {},
  selectedDeviceId,
  onSelect,
}: StationsTabProps) {
  const nowMs = useNowMs();

  if (stations.length === 0) {
    return (
      <div className="rounded-obs-lg border border-dashed border-obs-border p-8 text-center text-xs text-obs-secondary">
        Chưa có trạm nào được cấu hình trong hệ thống.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {stations.map((station) => {
        const isSelected = station.device_id === selectedDeviceId;
        const lastMs = station.last_seen_at ? Date.parse(station.last_seen_at) : NaN;
        const isOnline =
          Number.isFinite(lastMs) && nowMs - lastMs <= STATION_ONLINE_THRESHOLD_MS;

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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio
                  className={`h-4 w-4 ${isOnline ? "text-emerald-600" : "text-obs-secondary"}`}
                  aria-hidden="true"
                />
                <span className="text-sm font-bold text-obs-primary">
                  {formatStationDisplayName(
                    station.device_id,
                    stationNames[station.device_id],
                  )}
                </span>
              </div>
              <span
                className={`rounded-obs-sm px-2 py-0.5 text-[11px] font-medium ${
                  isOnline
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-obs-elevated text-obs-secondary"
                }`}
              >
                {isOnline ? "Đang cập nhật" : "Chờ dữ liệu"}
              </span>
            </div>

            <div className="mt-4 text-xs text-obs-secondary">
              <div>
                Gần nhất:{" "}
                <span className="font-medium text-obs-primary">
                  {formatRelativeSeconds(station.last_seen_at, nowMs)}
                </span>
              </div>
              {station.last_seen_at && (
                <div className="mt-0.5 font-mono text-[11px] tabular-nums">
                  {formatVnDateTime(station.last_seen_at)}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
