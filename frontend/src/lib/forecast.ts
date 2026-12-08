import type { ForecastEntry } from "../api/types";

export const ALERT_LABELS: Record<number, string> = {
  0: "An toàn",
  1: "Cảnh báo",
  2: "Nguy hiểm",
};

export interface ValidatedForecast extends ForecastEntry {
  horizon_seconds: number;
  level_cm: number;
}

export function formatHorizon(seconds: number): string {
  return seconds % 60 === 0 ? `${Math.floor(seconds / 60)} phút` : `${seconds} giây`;
}

export function stationDeviceIds(
  payload: { items?: Array<{ device_id?: unknown }> } | null | undefined,
  defaultDeviceId: string,
): string[] {
  const items = payload && Array.isArray(payload.items) ? payload.items : [];
  const deviceIds: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const id = item.device_id;
    if (typeof id === "string" && id.trim() && !deviceIds.includes(id)) {
      deviceIds.push(id);
    }
  }
  if (deviceIds.length === 0) {
    deviceIds.push(defaultDeviceId);
  }
  return deviceIds;
}

export function forecastHorizonSeconds(item: ForecastEntry): number | null {
  let raw: unknown = item.horizon_seconds;
  if (raw === undefined || raw === null) {
    const minutes = item.horizon_minutes;
    if (minutes === undefined || minutes === null || typeof minutes === "boolean") {
      return null;
    }
    const parsedMinutes = Number(minutes);
    if (!Number.isFinite(parsedMinutes)) return null;
    raw = parsedMinutes * 60;
  }
  if (typeof raw === "boolean" || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || !Number.isInteger(value)) {
    return null;
  }
  return value;
}

export function forecastLevelCm(item: ForecastEntry): number | null {
  const raw: unknown = item.level_cm;
  if (raw === undefined || raw === null || typeof raw === "boolean" || raw === "") {
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function selectModelForecasts(
  inference: { mode?: unknown; forecasts?: unknown } | null | undefined,
  options: { requireReady?: boolean } = {},
): { selected: Record<number, ValidatedForecast>; issues: string[] } {
  const requireReady = options.requireReady ?? true;
  if (!inference || typeof inference !== "object") {
    return { selected: {}, issues: ["inference_missing"] };
  }
  if (inference.mode !== "model") {
    return { selected: {}, issues: ["inference_mode_not_model"] };
  }
  const rawItems = inference.forecasts;
  if (!Array.isArray(rawItems)) {
    return { selected: {}, issues: ["forecasts_not_list"] };
  }

  const selected: Record<number, ValidatedForecast> = {};
  const issues: string[] = [];

  rawItems.forEach((rawItem, index) => {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      issues.push(`forecast_${index}_not_object`);
      return;
    }
    const entry = rawItem as ForecastEntry;
    const horizon = forecastHorizonSeconds(entry);
    if (horizon === null) {
      issues.push(`forecast_${index}_invalid_horizon`);
      return;
    }
    const status = entry.status;
    if (requireReady && status !== "ready") {
      issues.push(`forecast_${horizon}s_${status || "status_missing"}`);
      return;
    }
    if (!requireReady && status !== undefined && status !== null && status !== "ready") {
      issues.push(`forecast_${horizon}s_${status}`);
      return;
    }
    const level = forecastLevelCm(entry);
    if (level === null) {
      issues.push(`forecast_${horizon}s_invalid_level`);
      return;
    }
    if (horizon in selected) {
      issues.push(`forecast_${horizon}s_duplicate`);
      return;
    }
    selected[horizon] = {
      ...entry,
      horizon_seconds: horizon,
      level_cm: level,
    };
  });

  const sorted: Record<number, ValidatedForecast> = {};
  for (const key of Object.keys(selected)
    .map(Number)
    .sort((a, b) => a - b)) {
    sorted[key] = selected[key];
  }
  return { selected: sorted, issues };
}
