import { describe, expect, it } from "vitest";
import { buildLevelChartOption } from "../../components/charts/buildLevelChartOption";
import {
  forecastHorizonSeconds,
  forecastLevelCm,
  formatHorizon,
  selectModelForecasts,
  stationDeviceIds,
} from "../forecast";
import { sensorValidity, validateStationConfig } from "../validity";
import { getOperatorStatus, recoveryProgress } from "../operatorStatus";

describe("dashboardView helpers", () => {
  it("uses API devices and falls back safely", () => {
    const payload = {
      items: [
        { device_id: "qa-new", last_seen_at: "2026-11-02T10:00:00+00:00" },
        { device_id: "qa-old", last_seen_at: "2026-11-02T09:00:00+00:00" },
        { device_id: "qa-new" },
        { bad: "row" },
      ],
    };
    expect(stationDeviceIds(payload, "default")).toEqual(["qa-new", "qa-old"]);
    expect(stationDeviceIds(null, "default")).toEqual(["default"]);
  });

  it("selects only ready outputs returned by model", () => {
    const inference = {
      mode: "model",
      forecasts: [
        { horizon_seconds: 30, level_cm: 14.2, status: "ready" },
        { horizon_seconds: 15, level_cm: 13.9, status: "ready" },
        { horizon_seconds: 60, level_cm: null, status: "prediction_failed" },
      ],
    };
    const { selected, issues } = selectModelForecasts(inference);
    expect(Object.keys(selected).map(Number)).toEqual([15, 30]);
    expect(selected[15].level_cm).toBe(13.9);
    expect(issues).toEqual(["forecast_60s_prediction_failed"]);
  });

  it("does not create or overwrite duplicate horizons", () => {
    const inference = {
      mode: "model",
      forecasts: [
        { horizon_seconds: 15, level_cm: 10, status: "ready" },
        { horizon_seconds: 15, level_cm: 99, status: "ready" },
        { horizon_seconds: "bad", level_cm: 20, status: "ready" },
      ],
    };
    const { selected, issues } = selectModelForecasts(inference);
    expect(selected).toEqual({
      15: { horizon_seconds: 15, level_cm: 10, status: "ready" },
    });
    expect(issues).toEqual(["forecast_15s_duplicate", "forecast_2_invalid_horizon"]);
  });

  it("converts legacy minute unit explicitly and rejects invalid horizon/level", () => {
    expect(forecastHorizonSeconds({ horizon_minutes: 1 })).toBe(60);
    expect(forecastHorizonSeconds({ horizon_seconds: 30, horizon_minutes: 9 })).toBe(30);
    expect(forecastHorizonSeconds({ horizon_seconds: 0 })).toBeNull();
    expect(forecastLevelCm({ level_cm: Number.NaN })).toBeNull();
    expect(forecastLevelCm({ level_cm: -1 })).toBeNull();
  });

  it("rejects non-model inference outputs", () => {
    const { selected, issues } = selectModelForecasts(
      { mode: "legacy", forecasts: [{ horizon_seconds: 15, level_cm: 10 }] },
      { requireReady: false },
    );
    expect(selected).toEqual({});
    expect(issues).toEqual(["inference_mode_not_model"]);
  });

  it("formats horizon in Vietnamese", () => {
    expect(formatHorizon(15)).toBe("15 giây");
    expect(formatHorizon(60)).toBe("1 phút");
    expect(formatHorizon(900)).toBe("15 phút");
  });
});

describe("sensorValidity and station config validation", () => {
  it("flags water and rain sensor errors accurately", () => {
    expect(sensorValidity({ quality_flags: [] })).toEqual({
      waterValid: true,
      rainValid: true,
    });
    expect(sensorValidity({ quality_flags: ["water_sensor_timeout"] })).toEqual({
      waterValid: false,
      rainValid: true,
    });
    expect(sensorValidity({ quality_flags: ["rain_sensor_invalid"] })).toEqual({
      waterValid: true,
      rainValid: false,
    });
    expect(sensorValidity({ quality_flags: ["unknown_flag"] })).toEqual({
      waterValid: false,
      rainValid: false,
    });
  });

  it("validates threshold relationships matching backend schema", () => {
    expect(
      validateStationConfig({
        overflow_level_cm: 40,
        warning_margin_cm: 10,
        hysteresis_cm: 2,
        recovery_hold_seconds: 120,
      }),
    ).toBeNull();

    expect(
      validateStationConfig({
        overflow_level_cm: 20,
        warning_margin_cm: 20,
        hysteresis_cm: 2,
        recovery_hold_seconds: 120,
      }),
    ).not.toBeNull();

    expect(
      validateStationConfig({
        overflow_level_cm: 40,
        warning_margin_cm: 5,
        hysteresis_cm: 5,
        recovery_hold_seconds: 120,
      }),
    ).not.toBeNull();
  });

  it("builds flat Obsidian ECharts options filtering invalid sensors", () => {
    const option = buildLevelChartOption({
      rows: [
        {
          device_id: "s1",
          timestamp: "2026-12-07T10:00:00Z",
          water_level_cm: 20,
          rain_rate_mmh: 5,
          quality_status: "valid",
          quality_flags: [],
          inference: {
            mode: "model",
            forecasts: [{ horizon_seconds: 15, level_cm: 22, status: "ready" }],
          },
        },
        {
          device_id: "s1",
          timestamp: "2026-12-07T10:00:05Z",
          water_level_cm: 99,
          rain_rate_mmh: 6,
          quality_status: "invalid",
          quality_flags: ["water_sensor_timeout"],
        },
      ],
      activeForecasts: {
        15: { horizon_seconds: 15, level_cm: 22, status: "ready" },
      },
      warningLevelCm: 30,
      overflowLevelCm: 40,
      windowSeconds: 300,
    }) as { series: Array<{ name: string; data: Array<[number, number]> }> };

    expect(option.series).toHaveLength(3);
    expect(option.series[0].data).toHaveLength(1);
    expect(option.series[1].data).toHaveLength(2);
    expect(option.series[2].name).toBe("AI dự đoán +15 giây");
  });
});

describe("operator status", () => {
  const sample = {
    device_id: "s1", timestamp: "2026-12-07T10:00:00Z",
    water_level_cm: 22, rain_rate_mmh: 0, quality_status: "valid",
  };

  it("does not present an old safe sample as current safety", () => {
    expect(getOperatorStatus({ ...sample, alert_level: 0, stale: true }).state).toBe("stale");
    expect(getOperatorStatus({ ...sample, alert_level: 2, stale: true }).state).toBe("stale");
  });

  it("distinguishes missing evaluation from a safe evaluation", () => {
    expect(getOperatorStatus(null).state).toBe("waiting");
    expect(getOperatorStatus({ ...sample, alert_level: null }).state).toBe("unknown");
    expect(getOperatorStatus({ ...sample, alert_level: 0 }).state).toBe("normal");
  });
});

it("distinguishes forecast, held and measured danger", () => {
  const sample = {device_id: "a", timestamp: "", quality_status: "valid", rain_rate_mmh: 0,
    water_level_cm: 12, alert_level: 2};
  expect(getOperatorStatus({...sample, alert_source: "model"}).title).toContain("Dự báo");
  expect(getOperatorStatus({...sample, alert_source: "held"}).title).toContain("Chưa đủ");
  expect(getOperatorStatus({...sample, water_level_cm: 40, safety_override: true}).title).toContain("đã đạt");
});

describe("recovery countdown", () => {
  const start = Date.parse("2026-12-29T12:00:00Z");
  const sample = {device_id: "demo", timestamp: new Date(start).toISOString(), quality_status: "valid",
    rain_rate_mmh: 0, water_level_cm: 32, alert_level: 2, alert_source: "held",
    inference: {status: "ready"}, recovery: {started_at: new Date(start).toISOString(),
      hold_seconds: 15, release_below_cm: 38, target_level: 1 as const}};
  it("counts from the server start, waits at zero and never lowers the tag locally", () => {
    expect(recoveryProgress(sample, start - 1000)?.remaining).toBe(15);
    expect(recoveryProgress(sample, start + 10500)?.remaining).toBe(5);
    expect(recoveryProgress(sample, start + 16000)?.remaining).toBe(0);
    expect(getOperatorStatus(sample).state).toBe("danger");
  });
  it("hides cancelled, stale and invalid holds", () => {
    for (const update of [{recovery: null}, {stale: true}, {alert_level: 1},
      {quality_status: "invalid"}, {inference: {status: "warming_up"}}]) {
      expect(recoveryProgress({...sample, ...update}, start)).toBeNull();
    }
  });
});
