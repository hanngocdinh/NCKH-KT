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
  expectedHorizons?: number[];
  modelReady?: boolean;
  inferenceStatus?: string;
  isStale?: boolean;
}

const DEFAULT_HORIZONS = [15, 30, 60];

export function KpiGrid({
  waterLevelCm,
  rainRateMmh,
  rainValid,
  warningLevelCm,
  overflowLevelCm,
  forecasts,
  expectedHorizons = DEFAULT_HORIZONS,
  modelReady = false,
  inferenceStatus,
  isStale = false,
}: KpiGridProps) {
  const baseHorizons =
    expectedHorizons.length > 0 ? expectedHorizons : DEFAULT_HORIZONS;
  const horizons = Array.from(
    new Set([...baseHorizons, ...Object.keys(forecasts).map(Number)]),
  ).sort((a, b) => a - b);

  const overflowPct =
    waterLevelCm !== null && overflowLevelCm && overflowLevelCm > 0
      ? Math.round((waterLevelCm / overflowLevelCm) * 100)
      : null;

  const gridCols = "sm:grid-cols-2 lg:grid-cols-5";

  return (
    <section
      aria-label="Chỉ số mực nước, lượng mưa và dự báo"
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
          {isStale ? "Đang chờ số liệu mới" : overflowPct !== null ? `${overflowPct}% mức tràn` : "Đang chờ số liệu"}
        </div>
      </div>

      <div className="rounded-obs-lg border border-obs-border bg-obs-surface p-4">
        <div className="flex items-center justify-between">
          <span className="obs-label">{isStale ? "Mưa lần đo cuối" : "Lượng mưa"}</span>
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
              Cần kiểm tra
            </span>
          )}
        </div>
        <div className="mt-1 text-[11px] text-obs-secondary">
          {isStale ? "Đang chờ số liệu mới" : rainRateMmh === null
            ? "Đang chờ số liệu"
            : rainValid
              ? describeRainRate(rainRateMmh)
              : "Đang kiểm tra thiết bị đo mưa"}
        </div>
      </div>

      {horizons.map((horizon) => {
        const item = forecasts[horizon];
        if (!item) {
          return (
            <div
              key={horizon}
              className="rounded-obs-lg border border-obs-border bg-obs-surface p-4"
            >
              <div className="flex items-center justify-between">
                <span className="obs-label">
                  AI dự đoán +{formatHorizon(horizon)}
                </span>
                <Sparkles className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
              </div>
              <div className="font-display mt-2 text-base font-semibold text-obs-secondary">
                {inferenceStatus === "warming_up"
                  ? "Đang tổng hợp..."
                  : modelReady
                    ? "Chưa có"
                    : "Chưa sẵn sàng"}
              </div>
              <div className="mt-1 text-[11px] text-obs-secondary">
                {inferenceStatus === "warming_up"
                  ? "Đang thu thập đủ mẫu đo"
                  : modelReady
                    ? "Đang chờ đủ số liệu"
                    : "Xem mục Thông tin hệ thống"}
              </div>
            </div>
          );
        }

        const delta =
          waterLevelCm !== null ? item.level_cm - waterLevelCm : null;
        const isDanger =
          overflowLevelCm !== null && item.level_cm >= overflowLevelCm;
        const isWarn =
          !isDanger &&
          warningLevelCm !== null &&
          item.level_cm >= warningLevelCm;

        const cardTone = isStale
          ? "border-obs-border opacity-80"
          : isDanger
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
              <span className="obs-label">
                AI dự đoán +{formatHorizon(horizon)}
              </span>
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
              {isStale
                ? "Lần dự báo cuối · Chờ dữ liệu mới"
                : isDanger
                  ? "Vượt mức tràn"
                  : isWarn
                    ? "Vượt cảnh báo"
                    : "Trong ngưỡng an toàn"}
            </div>
          </div>
        );
      })}
    </section>
  );
}
