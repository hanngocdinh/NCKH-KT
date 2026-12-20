import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CloudRain,
  Sparkles,
  Waves,
} from "lucide-react";
import type { ValidatedForecast } from "../../lib/forecast";
import { formatHorizon } from "../../lib/forecast";
import { describeRainRate } from "../../lib/format";

interface KpiGridProps {
  waterLevelCm: number | null;
  rainRateMmh: number | null;
  rainValid: boolean;
  warningLevelCm: number | null;
  overflowLevelCm: number | null;
  forecasts: Record<number, ValidatedForecast>;
  modelReady?: boolean;
  inferenceStatus?: string;
  isStale?: boolean;
}

export function KpiGrid({
  waterLevelCm,
  rainRateMmh,
  rainValid,
  warningLevelCm,
  overflowLevelCm,
  forecasts,
  modelReady = false,
  inferenceStatus,
  isStale = false,
}: KpiGridProps) {
  const horizons = Object.keys(forecasts)
    .map(Number)
    .sort((a, b) => a - b);

  const overflowPct =
    waterLevelCm !== null && overflowLevelCm && overflowLevelCm > 0
      ? Math.round((waterLevelCm / overflowLevelCm) * 100)
      : null;

  const gridCols =
    horizons.length === 0 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-5";

  return (
    <section
      aria-label="Chỉ số cảm biến và dự báo AI"
      className={`grid grid-cols-1 gap-3 ${gridCols}`}
    >
      <div className="rounded-obs-lg border border-obs-border bg-obs-surface p-4">
        <div className="flex items-center justify-between">
          <span className="obs-label">{isStale ? "Mực nước lần đo cuối" : "Mực nước"}</span>
          <Waves className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
        </div>
        <div className="font-display mt-2 flex items-baseline gap-1 text-xl text-obs-primary">
          {waterLevelCm !== null ? (
            <>
              <span>{waterLevelCm.toFixed(1)}</span>
              <span className="font-mono text-xs font-normal text-obs-secondary">
                cm
              </span>
            </>
          ) : (
            <span className="text-base font-semibold text-obs-secondary">
              Chưa có
            </span>
          )}
        </div>
        <div className="mt-1 text-[11px] text-obs-secondary">
          {isStale ? "Đang chờ số đo mới" : overflowPct !== null ? `${overflowPct}% mức tràn` : "Chờ mẫu hợp lệ"}
        </div>
      </div>

      <div className="rounded-obs-lg border border-obs-border bg-obs-surface p-4">
        <div className="flex items-center justify-between">
          <span className="obs-label">{isStale ? "Mưa lần đo cuối" : "Cường độ mưa"}</span>
          <CloudRain className="h-3.5 w-3.5 text-obs-secondary" aria-hidden="true" />
        </div>
        <div className="font-display mt-2 flex items-baseline gap-1 text-xl text-obs-primary">
          {rainRateMmh === null ? (
            <span className="text-base font-semibold text-obs-secondary">
              Chưa có
            </span>
          ) : rainValid ? (
            <>
              <span>{rainRateMmh.toFixed(1)}</span>
              <span className="font-mono text-xs font-normal text-obs-secondary">
                mm/h
              </span>
            </>
          ) : (
            <span className="text-base font-semibold text-obs-secondary">
              Không hợp lệ
            </span>
          )}
        </div>
        <div className="mt-1 text-[11px] text-obs-secondary">
          {isStale ? "Đang chờ số đo mới" : rainRateMmh === null
            ? "Chờ mẫu hợp lệ"
            : rainValid
              ? describeRainRate(rainRateMmh)
              : "Cảm biến mưa lỗi"}
        </div>
      </div>

      {horizons.length > 0 ? (
        horizons.map((horizon) => {
          const item = forecasts[horizon];
          const delta =
            waterLevelCm !== null ? item.level_cm - waterLevelCm : null;
          const isDanger =
            overflowLevelCm !== null && item.level_cm >= overflowLevelCm;
          const isWarn =
            !isDanger &&
            warningLevelCm !== null &&
            item.level_cm >= warningLevelCm;

          const cardTone = isDanger
            ? "border-red-300"
            : isWarn
              ? "border-amber-300"
              : "border-obs-border";

          return (
            <div
              key={horizon}
              className={`rounded-obs-lg border bg-obs-surface p-4 ${cardTone}`}
            >
              <div className="flex items-center justify-between">
                <span className="obs-label">+{formatHorizon(horizon)}</span>
                <Sparkles className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-1.5">
                <span className="font-display flex items-baseline gap-1 text-xl text-obs-primary">
                  <span>{item.level_cm.toFixed(1)}</span>
                  <span className="font-mono text-xs font-normal text-obs-secondary">
                    cm
                  </span>
                </span>
                {delta !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-obs-sm px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                      delta > 0.1
                        ? isDanger
                          ? "bg-red-50 text-red-700"
                          : isWarn
                            ? "bg-amber-50 text-amber-700"
                            : "bg-obs-accent-subtle text-obs-accent"
                        : delta < -0.1
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-obs-elevated text-obs-secondary"
                    }`}
                  >
                    {delta > 0.1 ? (
                      <>
                        <ArrowUpRight className="h-2.5 w-2.5" aria-hidden="true" />+
                        {delta.toFixed(1)}
                      </>
                    ) : delta < -0.1 ? (
                      <>
                        <ArrowDownRight className="h-2.5 w-2.5" aria-hidden="true" />
                        {delta.toFixed(1)}
                      </>
                    ) : (
                      <>
                        <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                        0.0
                      </>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-obs-secondary">
                {isDanger
                  ? "Vượt mức tràn"
                  : isWarn
                    ? "Vượt cảnh báo"
                    : "Trong ngưỡng an toàn"}
              </div>
            </div>
          );
        })
      ) : (
        <div className="rounded-obs-lg border border-obs-border bg-obs-surface p-4">
          <div className="flex items-center justify-between">
            <span className="obs-label">Dự báo AI</span>
            <Sparkles className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
          </div>
          <div className="font-display mt-2 text-base font-semibold text-obs-secondary">
            {isStale
              ? "Chờ dữ liệu mới"
              : inferenceStatus === "warming_up"
              ? "Đang gom mẫu..."
              : modelReady
                ? "Chờ chuỗi mẫu"
                : "Chưa nạp model"}
          </div>
          <div className="mt-1 text-[11px] text-obs-secondary">
            {isStale
              ? "Dự báo cũ đã được ẩn"
              : modelReady
              ? "Tự dự báo khi đủ 4 mẫu hợp lệ"
              : "Kiểm tra mục Thông số kỹ thuật"}
          </div>
        </div>
      )}
    </section>
  );
}
