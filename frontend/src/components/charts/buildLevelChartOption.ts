import type { EChartsCoreOption } from "echarts/core";
import type { TelemetryItem } from "../../api/types";
import {
  formatHorizon,
  selectModelForecasts,
  type ValidatedForecast,
} from "../../lib/forecast";
import { formatVnDateTime, formatVnTime } from "../../lib/format";
import { sensorValidity } from "../../lib/validity";

type PointTuple = [number, number];

interface ChartThemePalette {
  accent: string;
  areaFill: string;
  rainFill: string;
  primaryText: string;
  secondaryText: string;
  tooltipBg: string;
  tooltipBorder: string;
  splitLine: string;
  warningLabel: string;
  dangerLabel: string;
  forecastShades: readonly string[];
}

const DARK_PALETTE: ChartThemePalette = {
  accent: "#A78BFA",
  areaFill: "rgba(167, 139, 250, 0.09)",
  rainFill: "rgba(139, 134, 153, 0.4)",
  primaryText: "#E9E6F2",
  secondaryText: "#8B8699",
  tooltipBg: "#1C1829",
  tooltipBorder: "rgba(139, 134, 153, 0.3)",
  splitLine: "rgba(139, 134, 153, 0.16)",
  warningLabel: "#FBBF24",
  dangerLabel: "#F87171",
  forecastShades: ["#E9E6F2", "#C4B5FD", "#8B8699"],
};

const LIGHT_PALETTE: ChartThemePalette = {
  accent: "#7C3AED",
  areaFill: "rgba(124, 58, 237, 0.08)",
  rainFill: "rgba(104, 98, 120, 0.32)",
  primaryText: "#161321",
  secondaryText: "#686278",
  tooltipBg: "#FFFFFF",
  tooltipBorder: "rgba(104, 98, 120, 0.25)",
  splitLine: "rgba(104, 98, 120, 0.14)",
  warningLabel: "#B45309",
  dangerLabel: "#B91C1C",
  forecastShades: ["#161321", "#6D28D9", "#686278"],
};

const MAX_VISIBLE_SYMBOLS = 40;
const Y_HEADROOM_FACTOR = 1.15;
const MIN_Y_AXIS_CM = 10;

interface TooltipParam {
  seriesName: string;
  value: PointTuple;
  color: string;
}

function filterRowsByWindow(
  rows: TelemetryItem[],
  windowSeconds: number | null,
): TelemetryItem[] {
  const validRows = rows
    .filter((r) => Boolean(r.timestamp) && !Number.isNaN(Date.parse(r.timestamp)))
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  if (windowSeconds === null || validRows.length === 0) {
    return validRows;
  }
  const latestMs = Date.parse(validRows[validRows.length - 1].timestamp);
  const cutoffMs = latestMs - windowSeconds * 1000;
  return validRows.filter((row) => Date.parse(row.timestamp) >= cutoffMs);
}

function extractSeriesPoints(
  rows: TelemetryItem[],
  horizons: number[],
): {
  waterPoints: PointTuple[];
  rainPoints: PointTuple[];
  forecastPoints: Map<number, PointTuple[]>;
} {
  const waterPoints: PointTuple[] = [];
  const rainPoints: PointTuple[] = [];
  const forecastPoints = new Map<number, PointTuple[]>(
    horizons.map((h) => [h, []]),
  );

  for (const row of rows) {
    const ts = Date.parse(row.timestamp);
    const { waterValid, rainValid } = sensorValidity(row);

    if (waterValid && Number.isFinite(row.water_level_cm)) {
      waterPoints.push([ts, row.water_level_cm]);
    }
    if (rainValid && Number.isFinite(row.rain_rate_mmh)) {
      rainPoints.push([ts, row.rain_rate_mmh]);
    }
    if (horizons.length > 0 && row.inference) {
      const { selected } = selectModelForecasts(row.inference, { requireReady: false });
      for (const horizon of horizons) {
        const forecast = selected[horizon];
        if (forecast) {
          forecastPoints.get(horizon)?.push([ts + horizon * 1000, forecast.level_cm]);
        }
      }
    }
  }

  return { waterPoints, rainPoints, forecastPoints };
}

function buildThresholdLines(
  warningLevelCm: number | null,
  overflowLevelCm: number | null,
  palette: ChartThemePalette,
): Array<Record<string, unknown>> {
  const lines: Array<Record<string, unknown>> = [];
  if (warningLevelCm !== null) {
    lines.push({
      yAxis: warningLevelCm,
      name: "Ngưỡng cảnh báo",
      lineStyle: { color: "#FBBF24", type: "dashed", width: 1.5 },
      label: {
        formatter: `Cảnh báo: ${warningLevelCm.toFixed(1)} cm`,
        color: palette.warningLabel,
        fontSize: 11,
        fontFamily: '"JetBrains Mono", monospace',
        position: "insideStartTop",
      },
    });
  }
  if (overflowLevelCm !== null) {
    lines.push({
      yAxis: overflowLevelCm,
      name: "Mức tràn",
      lineStyle: { color: "#F87171", type: "dashed", width: 1.5 },
      label: {
        formatter: `Mức tràn: ${overflowLevelCm.toFixed(1)} cm`,
        color: palette.dangerLabel,
        fontSize: 11,
        fontFamily: '"JetBrains Mono", monospace',
        position: "insideStartTop",
      },
    });
  }
  return lines;
}

function formatTooltipHtml(params: TooltipParam[]): string {
  if (!Array.isArray(params) || params.length === 0) return "";
  const timestampIso = new Date(params[0].value[0]).toISOString();
  const header = `<div style="font-weight:700;margin-bottom:6px;font-family:'JetBrains Mono',monospace">${formatVnDateTime(timestampIso)}</div>`;
  const rows = params.map((item) => {
    const unit = item.seriesName.toLowerCase().includes("mưa") ? "mm/h" : "cm";
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px">
      <span><span style="display:inline-block;width:8px;height:8px;border-radius:99px;background:${item.color};margin-right:6px"></span>${item.seriesName}</span>
      <strong style="font-family:'JetBrains Mono',monospace">${Number(item.value[1]).toFixed(1)} ${unit}</strong>
    </div>`;
  });
  return header + rows.join("");
}

export interface BuildChartOptionParams {
  rows: TelemetryItem[];
  activeForecasts: Record<number, ValidatedForecast>;
  warningLevelCm: number | null;
  overflowLevelCm: number | null;
  windowSeconds: number | null;
  theme: "light" | "dark";
}

export function buildLevelChartOption({
  rows,
  activeForecasts,
  warningLevelCm,
  overflowLevelCm,
  windowSeconds,
  theme,
}: BuildChartOptionParams): EChartsCoreOption {
  const palette = theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE;
  const horizons = Object.keys(activeForecasts)
    .map(Number)
    .sort((a, b) => a - b);

  const visibleRows = filterRowsByWindow(rows, windowSeconds);
  const { waterPoints, rainPoints, forecastPoints } = extractSeriesPoints(
    visibleRows,
    horizons,
  );
  const markLines = buildThresholdLines(warningLevelCm, overflowLevelCm, palette);

  const peakWater = Math.max(
    overflowLevelCm ?? 40,
    ...waterPoints.map((p) => p[1]),
    ...Array.from(forecastPoints.values())
      .flat()
      .map((p) => p[1]),
    MIN_Y_AXIS_CM,
  );

  const series: Array<Record<string, unknown>> = [
    {
      name: "Mực nước (cm)",
      type: "line",
      smooth: 0.2,
      showSymbol: waterPoints.length <= MAX_VISIBLE_SYMBOLS,
      symbolSize: 5,
      data: waterPoints,
      itemStyle: { color: palette.accent },
      lineStyle: { width: 2.5, color: palette.accent },
      areaStyle: { color: palette.areaFill },
      markLine:
        markLines.length > 0
          ? { symbol: "none", silent: true, data: markLines }
          : undefined,
    },
    {
      name: "Lượng mưa (mm/h)",
      type: "bar",
      yAxisIndex: 1,
      barMaxWidth: 14,
      data: rainPoints,
      itemStyle: {
        color: palette.rainFill,
        borderRadius: [3, 3, 0, 0],
      },
    },
  ];

  horizons.forEach((horizon, index) => {
    const points = forecastPoints.get(horizon) ?? [];
    if (points.length === 0) return;
    const color = palette.forecastShades[index % palette.forecastShades.length];
    series.push({
      name: `Dự báo +${formatHorizon(horizon)}`,
      type: "line",
      smooth: 0.2,
      showSymbol: false,
      data: points,
      itemStyle: { color },
      lineStyle: { width: 1.75, type: "dashed", color },
    });
  });

  return {
    textStyle: { fontFamily: '"Inter", sans-serif' },
    animationDuration: 240,
    tooltip: {
      trigger: "axis",
      backgroundColor: palette.tooltipBg,
      borderColor: palette.tooltipBorder,
      textStyle: { color: palette.primaryText, fontSize: 12 },
      formatter: (params: TooltipParam[]) => formatTooltipHtml(params),
    },
    legend: {
      top: 0,
      right: 0,
      textStyle: { color: palette.secondaryText, fontSize: 12 },
    },
    grid: { left: 50, right: 54, top: 42, bottom: 36 },
    dataZoom: [{ type: "inside", xAxisIndex: 0, filterMode: "none" }],
    xAxis: {
      type: "time",
      axisLine: { lineStyle: { color: palette.splitLine } },
      axisLabel: {
        color: palette.secondaryText,
        fontSize: 11,
        fontFamily: '"JetBrains Mono", monospace',
        formatter: (val: number) => formatVnTime(new Date(val).toISOString()),
      },
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: "value",
        name: "Mực nước (cm)",
        min: 0,
        max: Math.ceil(peakWater * Y_HEADROOM_FACTOR),
        nameTextStyle: { color: palette.secondaryText, fontSize: 11 },
        axisLabel: {
          color: palette.secondaryText,
          fontSize: 11,
          fontFamily: '"JetBrains Mono", monospace',
        },
        splitLine: { lineStyle: { color: palette.splitLine } },
      },
      {
        type: "value",
        name: "Mưa (mm/h)",
        min: 0,
        nameTextStyle: { color: palette.secondaryText, fontSize: 11 },
        axisLabel: {
          color: palette.secondaryText,
          fontSize: 11,
          fontFamily: '"JetBrains Mono", monospace',
        },
        splitLine: { show: false },
      },
    ],
    series,
  };
}
