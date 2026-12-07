import type { StationConfigUpdate } from "../api/types";

export const WATER_INVALID_FLAGS = new Set([
  "water_sensor_invalid",
  "water_sensor_timeout",
  "water_not_calibrated",
]);

export const RAIN_INVALID_FLAGS = new Set([
  "rain_sensor_unverified",
  "rain_sensor_invalid",
]);

export const TIME_INVALID_FLAGS = new Set([
  "clock_invalid",
  "clock_reconstructed",
  "timestamp_in_future",
  "stale_timestamp",
  "out_of_order",
]);

export const KNOWN_FLAGS = new Set([
  ...WATER_INVALID_FLAGS,
  ...RAIN_INVALID_FLAGS,
  ...TIME_INVALID_FLAGS,
  "unexpected_sample_interval",
]);

export function parseQualityFlags(raw: unknown): Set<string> {
  let value = raw ?? [];
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return new Set(["quality_flags_invalid"]);
    }
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    return new Set(["quality_flags_invalid"]);
  }
  return new Set(value as string[]);
}

export function sensorValidity(row: { quality_flags?: unknown }): {
  waterValid: boolean;
  rainValid: boolean;
} {
  const flags = parseQualityFlags(row.quality_flags);
  let hasUnknown = false;
  let hasWaterInvalid = false;
  let hasRainInvalid = false;

  for (const flag of flags) {
    if (!KNOWN_FLAGS.has(flag)) hasUnknown = true;
    if (WATER_INVALID_FLAGS.has(flag)) hasWaterInvalid = true;
    if (RAIN_INVALID_FLAGS.has(flag)) hasRainInvalid = true;
  }

  return {
    waterValid: !(hasUnknown || hasWaterInvalid),
    rainValid: !(hasUnknown || hasRainInvalid),
  };
}

export function validateStationConfig(input: StationConfigUpdate): string | null {
  if (!Number.isFinite(input.overflow_level_cm) || input.overflow_level_cm <= 0 || input.overflow_level_cm > 1000) {
    return "Mức tràn phải lớn hơn 0 và không vượt quá 1000 cm.";
  }
  if (!Number.isFinite(input.warning_margin_cm) || input.warning_margin_cm <= 0 || input.warning_margin_cm > 1000) {
    return "Vùng đệm cảnh báo phải lớn hơn 0 và không vượt quá 1000 cm.";
  }
  const warningLevel = input.overflow_level_cm - input.warning_margin_cm;
  if (warningLevel <= 0) {
    return "Vùng đệm cảnh báo phải nhỏ hơn mức tràn.";
  }
  if (!Number.isFinite(input.hysteresis_cm) || input.hysteresis_cm < 0 || input.hysteresis_cm > 100) {
    return "Hysteresis phải nằm trong khoảng 0 đến 100 cm.";
  }
  if (input.hysteresis_cm >= Math.min(warningLevel, input.warning_margin_cm)) {
    return "Hysteresis phải nhỏ hơn cả ngưỡng cảnh báo và vùng đệm cảnh báo.";
  }
  if (!Number.isInteger(input.recovery_hold_seconds) || input.recovery_hold_seconds < 0 || input.recovery_hold_seconds > 86400) {
    return "Thời gian ổn định hạ mức phải từ 0 đến 86400 giây.";
  }
  return null;
}
