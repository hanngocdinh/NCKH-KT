import { useState } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import type { AlertEpisode, TelemetryItem } from "../../api/types";
import { formatHorizon } from "../../lib/forecast";
import {
  formatRelativeSeconds,
  formatStationDisplayName,
  formatVnEventTime,
  formatVnTime,
} from "../../lib/format";
import { useNowMs } from "../../lib/useNowMs";
import { recoveryProgress, type OperatorStatus } from "../../lib/operatorStatus";

interface AlertHeroProps {
  latest: TelemetryItem | null;
  modelReady: boolean;
  status: OperatorStatus;
}

interface AlertVisuals {
  stripe: string;
  badge: string;
  dot: string;
}

function getAlertVisuals(state: OperatorStatus["state"]): AlertVisuals {
  if (state === "danger") {
    return {
      stripe: "border-l-red-500",
      badge: "border-red-200 bg-red-50 text-red-700",
      dot: "bg-red-500",
    };
  }
  if (state === "warning") {
    return {
      stripe: "border-l-amber-500",
      badge: "border-amber-200 bg-amber-50 text-amber-700",
      dot: "bg-amber-500",
    };
  }
  if (state === "normal") {
    return {
      stripe: "border-l-emerald-500",
      badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
      dot: "bg-emerald-500",
    };
  }
  return {
    stripe: state === "stale" ? "border-l-amber-500" : "border-l-obs-accent",
    badge: state === "stale" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-obs-border bg-obs-elevated text-obs-primary",
    dot: state === "stale" ? "bg-amber-500" : "bg-slate-400",
  };
}

function describeModelStatus(
  inferenceStatus: string | undefined,
  modelReady: boolean,
): string {
  if (inferenceStatus === "ready") return "AI sẵn sàng";
  if (inferenceStatus === "warming_up") return "AI khởi động";
  return modelReady ? "Chờ mẫu AI" : "AI chưa sẵn sàng";
}

function formatMainFactor(raw: string): string {
  const tokenMap: Record<string, string> = {
    warming_up: "đang khởi động AI",
    invalid_input: "cảm biến chưa hợp lệ",
    history_invalid: "dữ liệu bị gián đoạn",
    model_unavailable: "mô hình chưa sẵn sàng",
  };
  let formatted = raw;
  for (const [token, label] of Object.entries(tokenMap)) {
    formatted = formatted.replace(token, label);
  }
  return formatted;
}

export function AlertHero({ latest, modelReady, status }: AlertHeroProps) {
  const nowMs = useNowMs();
  const recovery = recoveryProgress(latest, nowMs);
  const { stripe, badge, dot } = getAlertVisuals(status.state);
  const updatedText = formatRelativeSeconds(
    latest?.timestamp ?? latest?.server_timestamp,
    nowMs,
  );
  const qualityText = !latest ? "Chưa có" : latest.stale ? "Đã cũ" :
    latest.quality_status === "valid" ? "Đạt chuẩn" : "Lỗi đo";
  const showFactor =
    !recovery &&
    Boolean(latest?.main_factor) &&
    !latest?.stale &&
    latest?.main_factor !== "Mực nước và mưa đang ổn định" &&
    latest?.main_factor !== status.title;

  return (
    <section
      aria-label="Trạng thái cảnh báo hiện tại"
      className={`flex h-full flex-col justify-between gap-2.5 rounded-obs-lg border border-obs-border border-l-3 bg-obs-surface p-4 ${stripe}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="obs-label">Trạng thái hiện tại</span>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-obs-secondary">
          <span className="rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 font-medium text-obs-primary">
            {qualityText}
          </span>
          <span className="rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 font-medium text-obs-secondary">
            {describeModelStatus(latest?.inference?.status, modelReady)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className={`inline-flex items-center gap-1.5 rounded-obs-sm border px-2.5 py-1 text-xs font-bold ${badge}`}
        >
          <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
          <span>{status.label}</span>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-obs-primary">
            {recovery ? (recovery.target_level === 1 ? "Đang xác nhận hạ xuống Cảnh báo" : "Đang xác nhận về Bình thường") : status.title}
          </h2>
          <p className="text-xs text-obs-secondary">
            <span className="tabular-nums">{updatedText}</span>
            {latest?.timestamp ? (
              <>
                {" · "}
                <span className="font-mono font-medium tabular-nums text-obs-primary">
                  {formatVnTime(latest.timestamp)}
                </span>
              </>
            ) : null}
            {latest?.safety_override ? " · Cảnh báo trực tiếp" : ""}
          </p>
        </div>
      </div>
      {recovery && (
        <div className="space-y-1.5 rounded-obs-md border border-obs-border bg-obs-bg p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-obs-primary">
            <strong>{recovery.remaining > 0 ? `Còn ${recovery.remaining}s` : "Chờ mẫu xác nhận"}</strong>
            <span className="font-mono tabular-nums">{recovery.elapsed}/{recovery.hold_seconds}s · &lt; {recovery.release_below_cm} cm</span>
          </div>
          <div role="progressbar" aria-label="Thời gian xác nhận hạ cảnh báo"
            aria-valuenow={recovery.elapsed} aria-valuemin={0} aria-valuemax={recovery.hold_seconds}
            className="h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className={`h-full rounded-full transition-[width] motion-reduce:transition-none ${recovery.target_level === 1 ? "bg-amber-500" : "bg-emerald-600"}`}
              style={{ width: `${100 * recovery.elapsed / recovery.hold_seconds}%` }} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-obs-border pt-2 text-xs">
        <span className="font-medium text-obs-primary">{status.action}</span>
        {showFactor && latest?.main_factor && (
          <span className="text-obs-secondary">
            {formatMainFactor(latest.main_factor)}
          </span>
        )}
      </div>
    </section>
  );
}

function describeEpisodeEventType(episode: AlertEpisode): string | null {
  if (episode.event_type === "sensor_overflow") return "Xác nhận tràn";
  if (episode.event_type === "surge_update") return "Nước dâng thêm";
  if (episode.event_type === "recovery") return "Hạ xuống Cảnh báo";
  if (episode.event_count > 1 || episode.event_id !== episode.first_event_id) {
    return "Cập nhật mức";
  }
  return null;
}

export interface AlertEpisodeCardProps {
  episode: AlertEpisode;
  dataLost?: boolean;
  dataLostReason?: string | null;
  compact?: boolean;
  onFocusStation?: (deviceId: string) => void;
  onOpenStationDetail?: (deviceId: string) => void;
}

export function AlertEpisodeCard({
  episode,
  dataLost = false,
  dataLostReason,
  compact = false,
  onFocusStation,
  onOpenStationDetail,
}: AlertEpisodeCardProps) {
  const isDanger = episode.alert_level === 2;
  const hasUpdate =
    episode.updated_at !== episode.started_at ||
    episode.event_id !== episode.first_event_id;
  const eventTag = describeEpisodeEventType(episode);
  const stationTitle = formatStationDisplayName(
    episode.device_id,
    episode.station_name === episode.device_id ? null : episode.station_name,
  );
  const thresholdText =
    episode.warning_level_cm != null && episode.overflow_level_cm != null
      ? `${episode.warning_level_cm.toFixed(0)}/${episode.overflow_level_cm.toFixed(0)} cm`
      : null;

  const measuredDiffers = (() => {
    if (!episode.measured_at) return false;
    const m = Date.parse(episode.measured_at);
    const u = Date.parse(episode.updated_at);
    return Number.isFinite(m) && Number.isFinite(u) && Math.abs(m - u) > 60_000;
  })();
  const showMeasuredTime = Boolean(episode.measured_at) && measuredDiffers;

  return (
    <article
      aria-label={`Thẻ cảnh báo ${stationTitle}`}
      className={`rounded-obs-lg border bg-obs-surface shadow-xs ${
        isDanger
          ? "border-red-200 border-l-3 border-l-red-600"
          : "border-amber-200 border-l-3 border-l-amber-500"
      } ${compact ? "p-2.5" : "flex h-full flex-col justify-between gap-2.5 p-4"}`}
    >
      <div>
        {!compact && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="obs-label">Đợt cảnh báo</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                episode.source_type === "simulated"
                  ? "bg-obs-accent-subtle text-obs-accent"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {episode.source_type === "simulated" ? "Mô phỏng" : "Thực"}
            </span>
          </div>
        )}

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-obs-sm border px-1.5 py-0.5 text-[10px] font-bold ${
                  isDanger
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isDanger ? "bg-red-600" : "bg-amber-500"}`}
                  aria-hidden="true"
                />
                <span>{isDanger ? "Nguy hiểm" : "Cảnh báo"}</span>
              </span>
              {compact && (
                <h3 className="truncate text-xs font-bold text-obs-primary">
                  {stationTitle}
                </h3>
              )}
              {compact && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    episode.source_type === "simulated"
                      ? "bg-obs-accent-subtle text-obs-accent"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {episode.source_type === "simulated" ? "Mô phỏng" : "Thực"}
                </span>
              )}
              {eventTag && (
                <span className="rounded border border-obs-border bg-obs-elevated px-1.5 py-0.5 text-[10px] font-medium text-obs-secondary">
                  {eventTag}
                </span>
              )}
            </div>

            <p
              title={episode.reason}
              className={`mt-1.5 text-xs ${compact ? "truncate text-[11px]" : "line-clamp-2"} text-obs-primary`}
            >
              {compact && (
                <>
                  <span className="font-mono text-obs-secondary/80">{episode.device_id}</span>
                  {" · "}
                </>
              )}
              <span className="font-medium">{episode.reason}</span>
            </p>
          </div>

          {(onFocusStation || onOpenStationDetail) && (
            <div className="flex shrink-0 items-center gap-1">
              {onFocusStation && (
                <button
                  type="button"
                  onClick={() => onFocusStation(episode.device_id)}
                  className="rounded-obs-sm border border-obs-border bg-obs-bg px-2 py-0.5 text-[10px] font-semibold text-obs-primary transition-colors hover:border-obs-accent hover:text-obs-accent"
                >
                  Vị trí
                </button>
              )}
              {onOpenStationDetail && (
                <button
                  type="button"
                  aria-label={`Mở chi tiết trạm ${stationTitle}`}
                  title="Chi tiết trạm"
                  onClick={() => onOpenStationDetail(episode.device_id)}
                  className="flex h-6 w-6 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-bg text-obs-secondary transition-colors hover:border-obs-accent hover:text-obs-accent"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {dataLost && (
          <div className="mt-2 flex items-center gap-1.5 rounded-obs-sm border border-slate-300 bg-slate-100 px-2 py-1 text-[11px] text-slate-700">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" aria-hidden="true" />
            <span className="truncate">
              <strong className="font-semibold">{dataLostReason || "Mất dữ liệu"}</strong>
              {" · Giữ số liệu lúc phát"}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-obs-sm bg-obs-bg/80 px-2.5 py-1.5 text-[11px]">
          <span>
            <span className="text-obs-secondary">Đo: </span>
            <strong className="font-mono font-bold tabular-nums text-obs-primary">
              {episode.water_level_cm != null ? `${episode.water_level_cm.toFixed(1)} cm` : "—"}
            </strong>
          </span>
          <span>
            <span className="text-obs-secondary">Dự báo: </span>
            <strong className="font-mono font-bold tabular-nums text-obs-primary">
              {episode.max_forecast_cm != null
                ? `${episode.max_forecast_cm.toFixed(1)} cm${
                    episode.max_forecast_horizon_seconds
                      ? ` (+${formatHorizon(episode.max_forecast_horizon_seconds)})`
                      : ""
                  }`
                : "—"}
            </strong>
          </span>
          {thresholdText && !compact && (
            <span>
              <span className="text-obs-secondary">Ngưỡng: </span>
              <span className="font-mono font-semibold tabular-nums text-obs-secondary">
                {thresholdText}
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-obs-secondary">
          <span className="font-mono tabular-nums">
            <strong className="font-sans font-semibold text-obs-primary">Bắt đầu:</strong>{" "}
            {formatVnEventTime(episode.started_at)}
          </span>
          {hasUpdate && (
            <span className="font-mono tabular-nums">
              <strong className="font-sans font-semibold text-obs-primary">Cập nhật:</strong>{" "}
              {formatVnEventTime(episode.updated_at)}
            </span>
          )}
          {showMeasuredTime && (
            <span className="font-mono tabular-nums">
              <strong className="font-sans font-medium text-obs-secondary">Giờ đo:</strong>{" "}
              {formatVnEventTime(episode.measured_at)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

interface ActiveAlertCardsPanelProps {
  episodes: AlertEpisode[];
  stationDataLoss?: Record<string, { lost: boolean; reason: string | null }>;
  onFocusStation?: (deviceId: string) => void;
  onOpenStationDetail?: (deviceId: string) => void;
}

export function ActiveAlertCardsPanel({
  episodes,
  stationDataLoss = {},
  onFocusStation,
  onOpenStationDetail,
}: ActiveAlertCardsPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (episodes.length === 0) return null;

  return (
    <aside
      aria-label="Thẻ cảnh báo đang hiệu lực"
      className="w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-obs-lg border border-red-200/80 bg-obs-surface/95 shadow-lg backdrop-blur-xs"
    >
      <div className="flex items-center justify-between border-b border-obs-border bg-red-50/70 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
          <span className="text-xs font-bold text-obs-primary">
            Cảnh báo ({episodes.length})
          </span>
        </div>
        <button
          type="button"
          aria-label={collapsed ? "Mở danh sách cảnh báo" : "Thu gọn danh sách cảnh báo"}
          onClick={() => setCollapsed((prev) => !prev)}
          className="rounded-obs-sm p-1 text-obs-secondary hover:bg-obs-surface hover:text-obs-primary"
        >
          {collapsed ? (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="max-h-[46vh] space-y-2 overflow-y-auto p-2">
          {episodes.map((episode) => {
            const loss = stationDataLoss[episode.device_id];
            return (
              <AlertEpisodeCard
                key={episode.episode_id}
                episode={episode}
                dataLost={Boolean(loss?.lost)}
                dataLostReason={loss?.reason}
                compact
                onFocusStation={onFocusStation}
                onOpenStationDetail={onOpenStationDetail}
              />
            );
          })}
        </div>
      )}
    </aside>
  );
}
