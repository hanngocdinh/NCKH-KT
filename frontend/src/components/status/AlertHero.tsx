import { AlertOctagon, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { TelemetryItem } from "../../api/types";
import { formatRelativeSeconds, formatVnTime } from "../../lib/format";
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
  Icon: typeof Clock;
}

function getAlertVisuals(state: OperatorStatus["state"]): AlertVisuals {
  if (state === "danger") {
    return {
      stripe: "border-l-red-500",
      badge: "border-red-200 bg-red-50 text-red-700",
      Icon: AlertOctagon,
    };
  }
  if (state === "warning") {
    return {
      stripe: "border-l-amber-500",
      badge: "border-amber-200 bg-amber-50 text-amber-700",
      Icon: AlertTriangle,
    };
  }
  if (state === "normal") {
    return {
      stripe: "border-l-emerald-500",
      badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
      Icon: CheckCircle2,
    };
  }
  return {
    stripe: state === "stale" ? "border-l-amber-500" : "border-l-obs-accent",
    badge: state === "stale" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-obs-border bg-obs-elevated text-obs-primary",
    Icon: Clock,
  };
}

function describeModelStatus(
  inferenceStatus: string | undefined,
  modelReady: boolean,
): string {
  if (inferenceStatus === "ready") return "Sẵn sàng";
  if (inferenceStatus === "warming_up") return "Đang khởi động";
  return modelReady ? "Đang chờ dữ liệu" : "Chưa sẵn sàng";
}

export function AlertHero({ latest, modelReady, status }: AlertHeroProps) {
  const nowMs = useNowMs();
  const recovery = recoveryProgress(latest, nowMs);
  const { stripe, badge, Icon } = getAlertVisuals(status.state);
  const updatedText = formatRelativeSeconds(
    latest?.server_timestamp ?? latest?.timestamp,
    nowMs,
  );
  const qualityText = !latest ? "Chưa có" : latest.stale ? "Đã cũ" :
    latest.quality_status === "valid" ? "Đạt chuẩn" : "Cần kiểm tra";

  return (
    <section
      aria-label="Trạng thái cảnh báo hiện tại"
      className={`flex h-full flex-col justify-between gap-3 rounded-obs-lg border border-obs-border border-l-3 bg-obs-surface p-4 ${stripe}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="obs-label">Tình trạng tại điểm đo</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 text-[11px] text-obs-secondary">
            Số liệu: <strong className="font-semibold text-obs-primary">{qualityText}</strong>
          </span>
          <span className="rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 text-[11px] text-obs-secondary">
            Dự báo:{" "}
            <strong className="font-semibold text-obs-primary">
              {describeModelStatus(latest?.inference?.status, modelReady)}
            </strong>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className={`inline-flex items-center gap-1.5 rounded-obs-sm border px-3 py-1.5 text-xs font-bold ${badge}`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{status.label}</span>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-obs-primary">
            {recovery ? (recovery.target_level === 1 ? "Đang xác nhận hạ xuống Cảnh báo" : "Đang xác nhận trở về An toàn") : status.title}
          </h2>
          <p className="text-xs text-obs-secondary">
            <span className="tabular-nums">{latest ? `Cập nhật gần nhất: ${updatedText}` : updatedText}</span>
            {latest?.timestamp ? (
              <>
                {" · "}
                <span className="font-medium tabular-nums text-obs-primary">
                  {formatVnTime(latest.timestamp)}
                </span>
              </>
            ) : null}
            {latest?.safety_override ? " · Cảnh báo trực tiếp tại điểm đo" : ""}
          </p>
        </div>
      </div>
      {recovery && (
        <div className="space-y-2 rounded-obs-md border border-obs-border bg-obs-bg p-3">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-obs-primary">
            <strong>{recovery.remaining > 0 ? `Còn ${recovery.remaining} giây` : "Chờ mẫu xác nhận"}</strong>
            <span className="font-mono tabular-nums">{recovery.elapsed} / {recovery.hold_seconds} giây</span>
          </div>
          <div role="progressbar" aria-label="Thời gian xác nhận hạ cảnh báo"
            aria-valuenow={recovery.elapsed} aria-valuemin={0} aria-valuemax={recovery.hold_seconds}
            className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div className={`h-full rounded-full transition-[width] motion-reduce:transition-none ${recovery.target_level === 1 ? "bg-amber-500" : "bg-emerald-600"}`}
              style={{ width: `${100 * recovery.elapsed / recovery.hold_seconds}%` }} />
          </div>
          <p className="text-xs text-obs-secondary">
            Số đo và mọi dự báo phải duy trì dưới {recovery.release_below_cm} cm trong {recovery.hold_seconds} giây.
          </p>
        </div>
      )}
      <p className="border-t border-obs-border pt-2.5 text-sm font-medium text-obs-primary">
        {status.action}
      </p>
      {!recovery && latest?.main_factor && !latest.stale && (
        <p className="text-xs text-obs-secondary">Ghi nhận: {latest.main_factor}</p>
      )}
    </section>
  );
}
