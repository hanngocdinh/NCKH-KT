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
      title: "Cảnh báo mức tràn — cần kiểm tra ngay",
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
    title: "Đang chờ dữ liệu đánh giá",
    Icon: Clock,
  };
}

function describeModelStatus(
  inferenceStatus: string | undefined,
  modelReady: boolean,
): string {
  if (inferenceStatus === "ready") return "SẴN SÀNG";
  if (inferenceStatus === "warming_up") return "KHỞI ĐỘNG";
  return modelReady ? "CHỜ MẪU" : "CHƯA SẴN SÀNG";
}

export function AlertHero({ latest, modelReady }: AlertHeroProps) {
  const nowMs = useNowMs();
  const alertLevel = latest?.alert_level ?? null;
  const label =
    alertLevel !== null && alertLevel in ALERT_LABELS
      ? ALERT_LABELS[alertLevel]
      : "Chưa đủ dữ liệu";

  const { stripe, badge, title, Icon } = getAlertVisuals(alertLevel);
  const factor = latest?.main_factor || title;
  const updatedText = formatRelativeSeconds(
    latest?.server_timestamp ?? latest?.timestamp,
    nowMs,
  );
  const qualityText =
    latest?.quality_status === "valid"
      ? "HỢP LỆ"
      : (latest?.quality_status ?? "CHƯA CÓ").toUpperCase();

  return (
    <section
      aria-label="Trạng thái cảnh báo hiện tại"
      className={`flex h-full flex-col justify-between rounded-obs-lg border border-obs-border border-l-4 bg-obs-surface p-6 ${stripe}`}
    >
      <div>
        <div className="obs-label">Trạng thái vận hành</div>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div
            className={`inline-flex items-center gap-2 rounded-obs-md border px-3.5 py-2 font-mono text-sm font-bold tracking-wider uppercase ${badge}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug text-obs-primary sm:text-xl">
              {factor}
            </h2>
            <p className="mt-1 text-xs text-obs-secondary">
              <span className="tabular-nums">{updatedText}</span> · Mẫu đo lúc{" "}
              <span className="font-mono font-medium text-obs-primary">
                {formatVnTime(latest?.timestamp)}
              </span>
              {latest?.safety_override ? " · Kích hoạt trực tiếp bởi cảm biến" : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-obs-sm border border-obs-border bg-obs-elevated px-2.5 py-1 font-mono text-[11px] text-obs-secondary">
          CHẤT LƯỢNG:{" "}
          <strong className="font-semibold text-obs-primary">{qualityText}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-obs-sm border border-obs-border bg-obs-elevated px-2.5 py-1 font-mono text-[11px] text-obs-secondary">
          MÔ HÌNH AI:{" "}
          <strong className="font-semibold text-obs-primary">
            {describeModelStatus(latest?.inference?.status, modelReady)}
          </strong>
        </span>
        {latest?.alert_source && (
          <span className="inline-flex items-center gap-1.5 rounded-obs-sm border border-obs-border bg-obs-elevated px-2.5 py-1 font-mono text-[11px] text-obs-secondary">
            NGUỒN:{" "}
            <strong className="font-semibold text-obs-primary">
              {latest.alert_source === "model" ? "DỰ BÁO AI" : "CẢM BIẾN"}
            </strong>
          </span>
        )}
      </div>
    </section>
  );
}
