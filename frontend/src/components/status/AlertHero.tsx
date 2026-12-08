import { AlertOctagon, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { TelemetryItem } from "../../api/types";
import { ALERT_LABELS } from "../../lib/forecast";
import { formatRelativeSeconds, formatVnTime } from "../../lib/format";
import { useNowMs } from "../../lib/useNowMs";

interface AlertHeroProps {
  latest: TelemetryItem | null;
  modelReady: boolean;
}

interface AlertVisuals {
  stripe: string;
  badge: string;
  title: string;
  Icon: typeof Clock;
}

function getAlertVisuals(alertLevel: number | null): AlertVisuals {
  if (alertLevel === 2) {
    return {
      stripe: "border-l-red-400",
      badge: "border-red-400/40 bg-red-500/15 text-red-400",
      title: "Cảnh báo mức tràn — kiểm tra ngay",
      Icon: AlertOctagon,
    };
  }
  if (alertLevel === 1) {
    return {
      stripe: "border-l-amber-400",
      badge: "border-amber-400/40 bg-amber-500/15 text-amber-400",
      title: "Mực nước tiến sát ngưỡng cảnh báo",
      Icon: AlertTriangle,
    };
  }
  if (alertLevel === 0) {
    return {
      stripe: "border-l-emerald-400",
      badge: "border-emerald-400/40 bg-emerald-500/15 text-emerald-400",
      title: "Hệ thống hoạt động bình thường",
      Icon: CheckCircle2,
    };
  }
  return {
    stripe: "border-l-obs-accent",
    badge: "border-obs-border bg-obs-elevated text-obs-primary",
    title: "Đang chờ dữ liệu từ thiết bị",
    Icon: Clock,
  };
}

function describeModelStatus(
  inferenceStatus: string | undefined,
  modelReady: boolean,
): string {
  if (inferenceStatus === "ready") return "SẴN SÀNG";
  if (inferenceStatus === "warming_up") return "KHỞI ĐỘNG";
  return modelReady ? "CHỜ MẪU" : "CHƯA NẠP";
}

export function AlertHero({ latest, modelReady }: AlertHeroProps) {
  const nowMs = useNowMs();
  const alertLevel = latest?.alert_level ?? null;
  const label =
    alertLevel !== null && alertLevel in ALERT_LABELS
      ? ALERT_LABELS[alertLevel]
      : "Chờ dữ liệu";

  const { stripe, badge, title, Icon } = getAlertVisuals(alertLevel);
  const factor = latest?.main_factor || title;
  const updatedText = formatRelativeSeconds(
    latest?.server_timestamp ?? latest?.timestamp,
    nowMs,
  );
  const qualityText =
    latest?.quality_status === "valid"
      ? "HỢP LỆ"
      : (latest?.quality_status ?? "—").toUpperCase();

  return (
    <section
      aria-label="Trạng thái cảnh báo hiện tại"
      className={`flex h-full flex-col justify-between gap-3 rounded-obs-lg border border-obs-border border-l-3 bg-obs-surface p-4 ${stripe}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="obs-label">Trạng thái vận hành</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 font-mono text-[10px] text-obs-secondary">
            MẪU: <strong className="text-obs-primary">{qualityText}</strong>
          </span>
          <span className="rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 font-mono text-[10px] text-obs-secondary">
            AI:{" "}
            <strong className="text-obs-primary">
              {describeModelStatus(latest?.inference?.status, modelReady)}
            </strong>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className={`inline-flex items-center gap-1.5 rounded-obs-sm border px-3 py-1.5 font-mono text-xs font-bold tracking-wider uppercase ${badge}`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-obs-primary">
            {factor}
          </h2>
          <p className="text-xs text-obs-secondary">
            <span className="tabular-nums">{updatedText}</span>
            {latest?.timestamp ? (
              <>
                {" · "}
                <span className="font-mono text-obs-primary">
                  {formatVnTime(latest.timestamp)}
                </span>
              </>
            ) : null}
            {latest?.safety_override ? " · Cảm biến kích hoạt" : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
