import { SlidersHorizontal } from "lucide-react";

interface WaterGaugeProps {
  currentLevelCm: number | null;
  warningLevelCm: number | null;
  overflowLevelCm: number | null;
  onEditThresholds?: () => void;
}

export function WaterGauge({
  currentLevelCm,
  warningLevelCm,
  overflowLevelCm,
  onEditThresholds,
}: WaterGaugeProps) {
  const overflow = overflowLevelCm ?? 40;
  const warning = warningLevelCm ?? 30;
  const level = currentLevelCm ?? 0;

  const maxScale = Math.max(overflow * 1.25, level * 1.15, 50);
  const pct = (val: number) => Math.min(98, Math.max(2, (val / maxScale) * 100));

  const currentPct =
    currentLevelCm !== null ? Math.min(100, Math.max(0, (level / maxScale) * 100)) : 0;
  const warningPct = pct(warning);
  const overflowPct = pct(overflow);

  const barColor =
    currentLevelCm === null
      ? "bg-obs-elevated"
      : level >= overflow
        ? "bg-red-400"
        : level >= warning
          ? "bg-amber-400"
          : "bg-obs-accent";

  const statusNote = (() => {
    if (currentLevelCm === null) return "Chưa có số đo mực nước hợp lệ";
    if (level >= overflow) {
      return `Đã vượt mức tràn ${(level - overflow).toFixed(1)} cm`;
    }
    if (level >= warning) {
      return `Vượt cảnh báo · còn ${(overflow - level).toFixed(1)} cm tới mức tràn`;
    }
    return `Còn ${(warning - level).toFixed(1)} cm tới ngưỡng cảnh báo`;
  })();

  return (
    <section
      aria-label="Thước đo mực nước so với ngưỡng"
      className="flex h-full flex-col justify-between rounded-obs-lg border border-obs-border bg-obs-surface p-6"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="obs-label">Thước đo ngưỡng</div>
          <h3 className="mt-1 text-sm font-bold text-obs-primary">
            Mực nước so với giới hạn
          </h3>
        </div>
        <div className="font-display text-2xl text-obs-primary">
          {currentLevelCm !== null ? (
            <>
              {currentLevelCm.toFixed(1)}
              <span className="ml-1 font-mono text-xs font-normal text-obs-secondary">
                cm
              </span>
            </>
          ) : (
            "—"
          )}
        </div>
      </div>

      <div className="my-5">
        <div
          className="relative h-3.5 w-full rounded-full bg-obs-elevated"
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
            className="absolute -top-1.5 h-6 w-0.5 bg-amber-400"
            style={{ left: `${warningPct}%` }}
            title={`Cảnh báo: ${warning.toFixed(1)} cm`}
          />
          <div
            className="absolute -top-1.5 h-6 w-0.5 bg-red-400"
            style={{ left: `${overflowPct}%` }}
            title={`Mức tràn: ${overflow.toFixed(1)} cm`}
          />
        </div>

        <div className="relative mt-2.5 h-5 font-mono text-[11px] tabular-nums">
          <span className="absolute left-0 text-obs-secondary">0</span>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap text-amber-400"
            style={{ left: `${warningPct}%` }}
          >
            {warning.toFixed(0)} cm
          </span>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap text-red-400"
            style={{ left: `${overflowPct}%` }}
          >
            {overflow.toFixed(0)} cm
          </span>
          <span className="absolute right-0 text-obs-secondary">
            {Math.round(maxScale)} cm
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-obs-secondary">
        <span>{statusNote}</span>
        {onEditThresholds && (
          <button
            type="button"
            onClick={onEditThresholds}
            className="inline-flex items-center gap-1.5 rounded-obs-sm border border-obs-border bg-obs-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-obs-primary transition-colors hover:border-obs-accent hover:text-obs-accent"
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            CHỈNH NGƯỠNG
          </button>
        )}
      </div>
    </section>
  );
}
