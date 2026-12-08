import { useEffect, useMemo, useState } from "react";
import { LineChart as LineChartIcon, Pause, Play } from "lucide-react";
import type { TelemetryItem } from "../../api/types";
import type { ValidatedForecast } from "../../lib/forecast";
import type { ChartRangeKey } from "../../lib/preferences";
import { buildLevelChartOption } from "./buildLevelChartOption";
import { EChartView } from "./EChartView";

interface LevelChartProps {
  rows: TelemetryItem[];
  activeForecasts: Record<number, ValidatedForecast>;
  warningLevelCm: number | null;
  overflowLevelCm: number | null;
  theme: "light" | "dark";
  defaultRange?: ChartRangeKey;
}

const RANGE_OPTIONS: ReadonlyArray<{
  key: ChartRangeKey;
  label: string;
  seconds: number | null;
}> = [
  { key: "5m", label: "5P", seconds: 5 * 60 },
  { key: "15m", label: "15P", seconds: 15 * 60 },
  { key: "1h", label: "1H", seconds: 60 * 60 },
  { key: "all", label: "TẤT CẢ", seconds: null },
];

export function LevelChart({
  rows,
  activeForecasts,
  warningLevelCm,
  overflowLevelCm,
  theme,
  defaultRange = "15m",
}: LevelChartProps) {
  const [range, setRange] = useState<ChartRangeKey>(defaultRange);
  const [paused, setPaused] = useState(false);
  const [frozenRows, setFrozenRows] = useState<TelemetryItem[] | null>(null);

  useEffect(() => {
    setRange(defaultRange);
  }, [defaultRange]);

  const displayedRows = paused && frozenRows ? frozenRows : rows;
  const windowSeconds =
    RANGE_OPTIONS.find((item) => item.key === range)?.seconds ?? null;

  const handleTogglePause = () => {
    if (paused) {
      setFrozenRows(null);
      setPaused(false);
      return;
    }
    setFrozenRows(rows);
    setPaused(true);
  };

  const option = useMemo(
    () =>
      buildLevelChartOption({
        rows: displayedRows,
        activeForecasts,
        warningLevelCm,
        overflowLevelCm,
        windowSeconds,
        theme,
      }),
    [
      displayedRows,
      activeForecasts,
      warningLevelCm,
      overflowLevelCm,
      windowSeconds,
      theme,
    ],
  );

  return (
    <section
      aria-label="Biểu đồ diễn biến mực nước"
      className="rounded-obs-lg border border-obs-border bg-obs-surface p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-bold text-obs-primary">
            Diễn biến mực nước &amp; Dự báo AI
          </h3>
          <span className="font-mono text-[10px] text-obs-secondary">UTC+7</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePause}
            className={`inline-flex h-7 items-center gap-1 rounded-obs-sm border px-2.5 font-mono text-[10px] font-medium tracking-wider transition-colors ${
              paused
                ? "border-obs-accent bg-obs-accent-subtle text-obs-accent"
                : "border-obs-border bg-obs-elevated text-obs-primary hover:border-obs-accent"
            }`}
          >
            {paused ? (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>TIẾP TỤC</span>
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                <span>TẠM DỪNG</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Khoảng thời gian biểu đồ"
            className="inline-flex h-7 items-center rounded-obs-sm border border-obs-border bg-obs-bg p-0.5"
          >
            {RANGE_OPTIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setRange(item.key)}
                className={`h-6 rounded-[4px] px-2 font-mono text-[10px] tracking-wider transition-colors ${
                  range === item.key
                    ? "bg-obs-surface font-semibold text-obs-accent"
                    : "text-obs-secondary hover:text-obs-primary"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {displayedRows.length === 0 ? (
        <div className="flex h-44 flex-col items-center justify-center gap-1.5 rounded-obs-md border border-dashed border-obs-border text-xs text-obs-secondary">
          <LineChartIcon className="h-4 w-4 opacity-60" aria-hidden="true" />
          <span>Chưa có dữ liệu lịch sử để hiển thị biểu đồ</span>
        </div>
      ) : (
        <EChartView option={option} heightPx={310} />
      )}
    </section>
  );
}
