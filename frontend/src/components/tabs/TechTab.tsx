import type { HealthResponse } from "../../api/types";
import { formatHorizon } from "../../lib/forecast";

interface TechTabProps {
  health: HealthResponse | undefined;
}

export function TechTab({ health }: TechTabProps) {
  const forecastReady = Boolean(health?.model_ready || health?.model_version);

  return (
    <div className="space-y-4">
      {health && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Hệ thống dự báo</div>
            <div className="mt-1.5 text-xs font-semibold text-obs-primary">
              {forecastReady ? "Đang hoạt động" : "Chưa sẵn sàng"}
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Mốc cảnh báo sớm</div>
            <div className="mt-1.5 text-xs font-semibold tabular-nums text-obs-primary">
              {health.forecast_horizons_seconds.map(formatHorizon).join(", ")}
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Người đang theo dõi</div>
            <div className="mt-1.5 text-xs font-semibold tabular-nums text-obs-primary">
              {health.active_subscribers} kết nối
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Dữ liệu đã ghi nhận</div>
            <div className="mt-1.5 text-xs font-semibold tabular-nums text-obs-primary">
              {health.database?.telemetry ?? 0} lượt đo ·{" "}
              {health.database?.alert_events ?? 0} cảnh báo
            </div>
          </div>
        </div>
      )}

      <div className="rounded-obs-md border border-obs-border bg-obs-bg p-3.5 text-xs text-obs-secondary">
        <strong className="text-obs-primary">Chú thích chất lượng số liệu:</strong>{" "}
        <span className="font-semibold text-obs-primary">Đạt chuẩn</span> — số liệu mới chính xác ·{" "}
        <span className="font-semibold text-obs-primary">Đã cũ</span> — dữ liệu cập nhật chậm (chỉ lưu tham khảo) ·{" "}
        <span className="font-semibold text-obs-primary">Cần kiểm tra</span> — số liệu bất thường tại điểm đo.
      </div>
    </div>
  );
}
