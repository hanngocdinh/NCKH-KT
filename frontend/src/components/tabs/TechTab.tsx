import type { HealthResponse } from "../../api/types";
import { formatHorizon } from "../../lib/forecast";

interface TechTabProps {
  health: HealthResponse | undefined;
}

export function TechTab({ health }: TechTabProps) {
  return (
    <div className="space-y-4">
      {health && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Phiên bản mô hình</div>
            <div className="mt-1.5 truncate font-mono text-xs font-semibold text-obs-primary">
              {health.model_version ?? "Chưa nạp"}
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Khung dự báo</div>
            <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
              {health.forecast_horizons_seconds.map(formatHorizon).join(", ")}
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Kết nối trực tuyến</div>
            <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
              {health.active_subscribers} đang kết nối
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Dữ liệu đã lưu</div>
            <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
              {health.database?.telemetry ?? 0} mẫu ·{" "}
              {health.database?.alert_events ?? 0} cảnh báo
            </div>
          </div>
        </div>
      )}

      <div className="rounded-obs-md border border-obs-border bg-obs-bg p-3.5 text-xs text-obs-secondary">
        <strong className="text-obs-primary">Trạng thái mẫu đo:</strong>{" "}
        <span className="font-semibold text-obs-primary">Hợp lệ</span> — mẫu mới đạt chuẩn ·{" "}
        <span className="font-semibold text-obs-primary">Đã cũ</span> — dữ liệu đến muộn (chỉ lưu lịch sử) ·{" "}
        <span className="font-semibold text-obs-primary">Lỗi cảm biến</span> — ngoài dải đo hoặc lệch thời gian.
      </div>
    </div>
  );
}
