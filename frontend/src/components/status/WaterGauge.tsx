import { SlidersHorizontal } from "lucide-react";

interface WaterGaugeProps {
  currentLevelCm: number | null;
  warningLevelCm: number | null;
  overflowLevelCm: number | null;
  isStale?: boolean;
  onEditThresholds?: () => void;
}

export function WaterGauge({
  currentLevelCm,
  warningLevelCm,
  overflowLevelCm,
  isStale = false,
  onEditThresholds,
}: WaterGaugeProps) {
  const overflow = overflowLevelCm ?? 40;
  const warning = warningLevelCm ?? 30;
  const level = currentLevelCm ?? 0;

  const maxScale = Math.max(overflow * 1.25, level * 1.15, 50);
  const pct = (val: number) => Math.min(98, Math.max(2, (val / maxScale) * 100));

  const currentPct =
    currentLevelCm !== null
      ? Math.min(100, Math.max(0, (level / maxScale) * 100))
      : 0;
  const warningPct = pct(warning);
  const overflowPct = pct(overflow);

  const barColor =
    currentLevelCm === null
      ? "bg-obs-elevated"
      : isStale
        ? "Số đo cuối cùng; cần mẫu mới để đánh giá hiện tại"
        : level >= overflow
        ? "bg-red-500"
        : level >= warning
          ? "bg-amber-500"
          : "bg-obs-accent";

  const statusNote =
    currentLevelCm === null
      ? "Chưa có số đo hợp lệ"
      : level >= overflow
        ? `Vượt mức tràn ${(level - overflow).toFixed(1)} cm`
        : level >= warning
          ? `Còn ${(overflow - level).toFixed(1)} cm tới mức tràn`
          : `Còn ${(warning - level).toFixed(1)} cm tới ngưỡng cảnh báo`;

  return (
    <section
      aria-label="Thước đo mực nước so với ngưỡng"
      className="flex h-full flex-col justify-between gap-2.5 rounded-obs-lg border border-obs-border bg-obs-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="obs-label">{isStale ? "Mực nước lần đo cuối" : "Mực nước so với ngưỡng"}</span>
        <div className="flex items-center gap-2">
          <span className="font-display text-lg text-obs-primary">
            {currentLevelCm !== null ? `${currentLevelCm.toFixed(1)} cm` : "—"}
          </span>
          {onEditThresholds && (
            <button
              type="button"
              onClick={onEditThresholds}
              className="inline-flex items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-elevated px-2 py-0.5 font-mono text-[10px] font-medium text-obs-primary transition-colors hover:border-obs-accent hover:text-obs-accent"
            >
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              Sửa ngưỡng
            </button>
          )}
        </div>
      </div>

      <div>
        <div
          className="relative h-2.5 w-full rounded-full bg-obs-elevated"
          role="progressbar"
          aria-valuenow={currentLevelCm ?? 0}
          aria-valuemin={0}
          aria-valuemax={Math.round(maxScale)}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${currentPct}%` }}
          />
          <div
            className="absolute -top-1 h-4.5 w-0.5 bg-amber-500"
            style={{ left: `${warningPct}%` }}
            title={`Cảnh báo: ${warning.toFixed(1)} cm`}
          />
          <div
            className="absolute -top-1 h-4.5 w-0.5 bg-red-500"
            style={{ left: `${overflowPct}%` }}
            title={`Mức tràn: ${overflow.toFixed(1)} cm`}
          />
        </div>

        <div className="relative mt-1.5 h-4 font-mono text-[10px] font-semibold tabular-nums">
          <span className="absolute left-0 font-normal text-obs-secondary">0</span>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap text-amber-700"
            style={{ left: `${warningPct}%` }}
          >
            {warning.toFixed(0)}
          </span>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap text-red-700"
            style={{ left: `${overflowPct}%` }}
          >
            {overflow.toFixed(0)}
          </span>
          <span className="absolute right-0 font-normal text-obs-secondary">
            {Math.round(maxScale)} cm
          </span>
        </div>
      </div>

      <p className="text-xs text-obs-secondary">{statusNote}</p>
    </section>
  );
}
