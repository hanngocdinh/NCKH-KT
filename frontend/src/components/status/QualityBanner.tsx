import type { TelemetryItem } from "../../api/types";

interface QualityBannerProps {
  lastReceived?: TelemetryItem | null;
  latest?: TelemetryItem | null;
}

export function QualityBanner({ lastReceived, latest }: QualityBannerProps) {
  if (!lastReceived) return null;

  // Chỉ hiện banner khi gói mới bị lỗi cảm biến/thời gian hoặc sai thứ tự trên trạm đang live.
  // Trạng thái dữ liệu đã cũ đã hiển thị rõ trực tiếp trên Trạng thái hiện tại & Thẻ cảnh báo.
  if (latest?.stale && lastReceived.quality_status !== "invalid") {
    return null;
  }

  if (lastReceived.is_live && lastReceived.quality_status === "valid") {
    return null;
  }

  const isError = lastReceived.quality_status === "invalid";
  const text = isError
    ? "Mẫu mới lỗi cảm biến hoặc thời gian đo · giữ số đo trước."
    : "Mẫu mới đến muộn / sai thứ tự · giữ số đo hiện tại.";

  return (
    <div
      className={`flex items-center gap-2 rounded-obs-md border border-obs-border border-l-3 bg-obs-surface px-3.5 py-2 text-xs text-obs-primary ${
        isError ? "border-l-red-500" : "border-l-amber-500"
      }`}
    >
      <span>{text}</span>
    </div>
  );
}
