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
}

export function KpiGrid({
  waterLevelCm,
  rainRateMmh,
  rainValid,
  warningLevelCm,
  overflowLevelCm,
  forecasts,
}: KpiGridProps) {
  const horizons = Object.keys(forecasts)
    .map(Number)
    .sort((a, b) => a - b);

  const overflowPct =
    waterLevelCm !== null && overflowLevelCm && overflowLevelCm > 0
      ? Math.round((waterLevelCm / overflowLevelCm) * 100)
      : null;

  return (
    <section
      aria-label="Chỉ số cảm biến và dự báo AI"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
    >
      {/* Current Water Level */}
      <div className="rounded-obs-lg border border-obs-border bg-obs-surface p-6">
        <div className="flex items-center justify-between">
          <span className="obs-label">Mực nước hợp lệ</span>
          <Waves className="h-4 w-4 text-obs-accent" aria-hidden="true" />
        </div>
        <div className="font-display mt-3 flex items-baseline gap-1.5 text-2xl text-obs-primary">
          {waterLevelCm !== null ? (
            <>
              <span>{waterLevelCm.toFixed(1)}</span>
              <span className="font-mono text-xs font-normal text-obs-secondary">
                cm
              </span>
            </>
          ) : (
            <span className="text-lg font-semibold text-obs-secondary">Chưa có</span>
          )}
        </div>
        <div className="mt-2 text-xs text-obs-secondary">
          {overflowPct !== null ? `${overflowPct}% so với mức tràn` : "Chờ mẫu hợp lệ"}
        </div>
      </div>

      {/* Rain Rate */}
      <div className="rounded-obs-lg border border-obs-border bg-obs-surface p-6">
        <div className="flex items-center justify-between">
          <span className="obs-label">Cường độ mưa</span>
          <CloudRain className="h-4 w-4 text-obs-secondary" aria-hidden="true" />
        </div>
        <div className="font-display mt-3 flex items-baseline gap-1.5 text-2xl text-obs-primary">
          {rainRateMmh === null ? (
            <span className="text-lg font-semibold text-obs-secondary">Chưa có</span>
          ) : rainValid ? (
            <>
              <span>{rainRateMmh.toFixed(1)}</span>
              <span className="font-mono text-xs font-normal text-obs-secondary">
                mm/h
              </span>
            </>
          ) : (
            <span className="text-lg font-semibold text-obs-secondary">
              Không hợp lệ
            </span>
          )}
        </div>
        <div className="mt-2 text-xs text-obs-secondary">
          {rainRateMmh === null
            ? "Chờ mẫu hợp lệ"
            : rainValid
              ? describeRainRate(rainRateMmh)
              : "Cảm biến mưa báo lỗi"}
        </div>
      </div>

      {/* Dynamic AI Forecast Cards */}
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
            ? "border-red-400/50"
            : isWarn
              ? "border-amber-400/50"
              : "border-obs-border";

          const deltaBadge = (() => {
            if (delta === null) return null;
            if (delta > 0.1) {
              return (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-obs-sm px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                    isDanger
                      ? "bg-red-500/15 text-red-400"
                      : isWarn
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-obs-accent-subtle text-obs-accent"
                  }`}
                >
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />+
                  {delta.toFixed(1)} cm
                </span>
              );
            }
            if (delta < -0.1) {
              return (
                <span className="inline-flex items-center gap-0.5 rounded-obs-sm bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-emerald-400">
                  <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                  {delta.toFixed(1)} cm
                </span>
              );
            }
            return (
              <span className="inline-flex items-center gap-0.5 rounded-obs-sm bg-obs-elevated px-2 py-0.5 font-mono text-[11px] text-obs-secondary">
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                ỔN ĐỊNH
              </span>
            );
          })();

          return (
            <div
              key={horizon}
              className={`rounded-obs-lg border bg-obs-surface p-6 ${cardTone}`}
            >
              <div className="flex items-center justify-between">
                <span className="obs-label">Dự báo +{formatHorizon(horizon)}</span>
                <Sparkles className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-display flex items-baseline gap-1.5 text-2xl text-obs-primary">
                  <span>{item.level_cm.toFixed(1)}</span>
                  <span className="font-mono text-xs font-normal text-obs-secondary">
                    cm
                  </span>
                </span>
                {deltaBadge}
              </div>
              <div className="mt-2 text-xs text-obs-secondary">
                {isDanger
                  ? "Dự báo vượt mức tràn"
                  : isWarn
                    ? "Dự báo vượt cảnh báo"
                    : "Trong ngưỡng an toàn"}
              </div>
            </div>
          );
        })
      ) : (
        <div className="flex items-center justify-center rounded-obs-lg border border-dashed border-obs-border bg-obs-surface p-6 text-center text-xs leading-relaxed text-obs-secondary sm:col-span-2 lg:col-span-3">
          <span className="max-w-md">
            Đang chờ đủ chuỗi mẫu hợp lệ để mô hình AI bắt đầu dự báo các mốc thời gian.
          </span>
        </div>
      )}
    </section>
  );
}
