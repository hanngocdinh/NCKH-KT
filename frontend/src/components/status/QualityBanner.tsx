import { AlertTriangle, Info, ShieldX } from "lucide-react";
import type { TelemetryItem } from "../../api/types";

interface QualityBannerProps {
  lastReceived?: TelemetryItem | null;
  latest?: TelemetryItem | null;
  modelReady?: boolean;
}

export function QualityBanner({
  lastReceived,
  latest,
  modelReady,
}: QualityBannerProps) {
  const notices: Array<{ tone: "error" | "warn" | "info"; text: string }> = [];

  if (
    lastReceived &&
    (!lastReceived.is_live || lastReceived.quality_status !== "valid")
  ) {
    notices.push({
      tone: lastReceived.quality_status === "invalid" ? "error" : "warn",
      text: `Mẫu mới nhất có trạng thái "${lastReceived.quality_status}" nên không thay thế số đo hiện tại.`,
    });
  }

  if (latest?.stale) {
    notices.push({
      tone: "warn",
      text: "Dữ liệu hiện tại đã cũ; đang chờ mẫu mới từ thiết bị.",
    });
  }

  if (latest?.inference && latest.inference.status !== "ready") {
    const status = latest.inference.status;
    notices.push({
      tone: "info",
      text:
        status === "warming_up"
          ? "AI đang thu thập thêm mẫu hợp lệ để bắt đầu dự báo."
          : `Mô hình AI chưa sẵn sàng (${status ?? "unknown"}).`,
    });
  } else if (modelReady === false) {
    notices.push({
      tone: "warn",
      text: "Mô hình AI hiện chưa khả dụng trên backend.",
    });
  }

  if (notices.length === 0) return null;

  const hasError = notices.some((n) => n.tone === "error");
  const hasWarn = notices.some((n) => n.tone === "warn");

  const accentBorder = hasError
    ? "border-l-red-400 text-obs-primary"
    : hasWarn
      ? "border-l-amber-400 text-obs-primary"
      : "border-l-obs-accent text-obs-primary";

  const iconColor = hasError
    ? "text-red-400"
    : hasWarn
      ? "text-amber-400"
      : "text-obs-accent";

  const Icon = hasError ? ShieldX : hasWarn ? AlertTriangle : Info;

  return (
    <div
      className={`flex items-start gap-3 rounded-obs-lg border border-obs-border border-l-4 bg-obs-surface px-4 py-3 text-sm ${accentBorder}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-relaxed text-obs-primary">
        {notices.map((notice, idx) => (
          <span key={idx}>{notice.text}</span>
        ))}
      </div>
    </div>
  );
}
