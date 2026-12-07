import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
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
  { key: "5m", label: "5 PHÚT", seconds: 5 * 60 },
  { key: "15m", label: "15 PHÚT", seconds: 15 * 60 },
  { key: "1h", label: "1 GIỜ", seconds: 60 * 60 },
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
      className="rounded-obs-lg border border-obs-border bg-obs-surface p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="obs-label">Biểu đồ trực tuyến</div>
          <h3 className="mt-1 text-base font-bold text-obs-primary">
            Diễn biến mực nước &amp; Dự báo AI
          </h3>
          <p className="mt-0.5 text-xs text-obs-secondary">
            Cuộn chuột để thu phóng · múi giờ Việt Nam (UTC+7)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePause}
            className={`inline-flex h-9 items-center gap-1.5 rounded-obs-md border px-3 font-mono text-[11px] font-medium tracking-wider transition-colors ${
              paused
                ? "border-obs-accent bg-obs-accent-subtle text-obs-accent"
                : "border-obs-border bg-obs-elevated text-obs-primary hover:border-obs-accent"
            }`}
          >
            {paused ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TIẾP TỤC LIVE</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TẠM DỪNG</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Khoảng thời gian biểu đồ"
            className="inline-flex rounded-obs-md border border-obs-border bg-obs-bg p-1"
          >
            {RANGE_OPTIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setRange(item.key)}
                className={`rounded-obs-sm px-2.5 py-1 font-mono text-[11px] tracking-wider transition-colors ${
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
        <div className="flex h-80 items-center justify-center rounded-obs-md border border-dashed border-obs-border text-sm text-obs-secondary">
          Chưa có lịch sử dữ liệu để vẽ biểu đồ.
        </div>
      ) : (
        <EChartView option={option} heightPx={360} />
      )}
    </section>
  );
}
