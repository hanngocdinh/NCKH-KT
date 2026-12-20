import { AlertTriangle, ShieldX } from "lucide-react";
import type { TelemetryItem } from "../../api/types";

interface QualityBannerProps {
  lastReceived?: TelemetryItem | null;
  latest?: TelemetryItem | null;
}

export function QualityBanner({ lastReceived, latest }: QualityBannerProps) {
  const notices: Array<{ tone: "error" | "warn"; text: string }> = [];
  const qualityDescription: Record<string, string> = {
    invalid: "bị lỗi cảm biến hoặc thời gian đo",
    stale: "đến muộn",
  };

  if (
    lastReceived &&
    (!lastReceived.is_live || lastReceived.quality_status !== "valid")
  ) {
    notices.push({
      tone: lastReceived.quality_status === "invalid" ? "error" : "warn",
      text: `Mẫu vừa nhận ${qualityDescription[lastReceived.quality_status] ?? "không hợp lệ"}; số đo hiện tại chưa được thay thế.`,
    });
  }

  if (latest?.stale) {
    notices.push({
      tone: "warn",
      text: "Chưa nhận được mẫu đo mới. Các số đo bên dưới là lần ghi nhận cuối, không phản ánh tình trạng hiện tại.",
    });
  }

  if (notices.length === 0) return null;

  const hasError = notices.some((n) => n.tone === "error");
  const Icon = hasError ? ShieldX : AlertTriangle;

  return (
    <div
      className={`flex items-center gap-2.5 rounded-obs-md border border-obs-border border-l-3 bg-obs-surface px-3.5 py-2 text-xs ${
        hasError ? "border-l-red-500" : "border-l-amber-500"
      }`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${hasError ? "text-red-600" : "text-amber-600"}`}
        aria-hidden="true"
      />
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-obs-primary">
        {notices.map((notice, idx) => (
          <span key={idx}>{notice.text}</span>
        ))}
      </div>
    </div>
  );
}
