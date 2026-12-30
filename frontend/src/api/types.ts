export interface BootstrapInfo {
  default_device_id: string;
  runtime_mode: "real" | "demo";
  public_read: boolean;
  dashboard_key_configured: boolean;
  dashboard_refresh_seconds: number;
  live_max_age_seconds?: number;
}

export interface StationSummary {
  device_id: string;
  last_seen_at: string | null;
}

export interface StationsResponse {
  items: StationSummary[];
}

export interface StationConfig {
  device_id: string;
  overflow_level_cm: number;
  warning_margin_cm: number;
  hysteresis_cm: number;
  recovery_hold_seconds: number;
  warning_level_cm: number;
  display_name?: string | null;
  location_desc?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  source_type?: "real" | "simulated";
  updated_at?: string | null;
}

export interface StationConfigUpdate {
  overflow_level_cm: number;
  warning_margin_cm: number;
  hysteresis_cm: number;
  recovery_hold_seconds: number;
  display_name?: string | null;
  location_desc?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  source_type?: "real" | "simulated";
}

export interface StationLocationUpdate {
  display_name: string | null;
  location_desc: string | null;
  latitude: number | null;
  longitude: number | null;
  source_type: "real" | "simulated";
}

export interface DeviceLiveness {
  online: boolean;
  last_seen_at?: string | null;
  offline_at?: string | null;
}

export interface AlertEpisodeForecast {
  horizon_seconds: number;
  level_cm: number;
}

export interface AlertEpisode {
  episode_id: string;
  device_id: string;
  station_name: string;
  source_type: "real" | "simulated";
  status: "active" | "closed";
  event_id: number;
  first_event_id: number;
  event_type: "escalation" | "sensor_overflow" | "surge_update" | "recovery" | string;
  telemetry_id?: number | null;
  alert_level: 0 | 1 | 2 | number;
  peak_level: 1 | 2 | number;
  alert_label: string;
  alert_source: string;
  reason: string;
  water_level_cm: number | null;
  rain_rate_mmh?: number | null;
  forecasts: AlertEpisodeForecast[];
  max_forecast_cm: number | null;
  max_forecast_horizon_seconds: number | null;
  warning_level_cm: number | null;
  overflow_level_cm: number | null;
  started_at: string;
  updated_at: string;
  measured_at?: string | null;
  ended_at?: string | null;
  closing_event_id?: number | null;
  closing_telemetry_id?: number | null;
  closing_measured_at?: string | null;
  closing_water_level_cm?: number | null;
  event_count: number;
}

export interface AlertEpisodeEvent {
  type: "alert_episode";
  action: "opened" | "updated" | "closed";
  device_id: string;
  episode: AlertEpisode;
  server_timestamp: string;
}

export interface ActiveAlertsResponse {
  server_timestamp: string;
  items: AlertEpisode[];
}

export interface AlertEpisodesResponse {
  server_timestamp: string;
  active: AlertEpisode[];
  history: AlertEpisode[];
}

export interface MapStationItem extends StationConfig {
  last_seen_at: string | null;
  last_received?: TelemetryItem | null;
  current_measurement?: TelemetryItem | null;
  current_inference?: TelemetryItem | null;
  alert_state?: Record<string, unknown> | null;
  active_alert_episode?: AlertEpisode | null;
  device_liveness?: DeviceLiveness | null;
}

export interface MapStationsResponse {
  server_timestamp: string;
  runtime_mode: "real" | "demo";
  model_ready: boolean;
  live_max_age_seconds: number;
  items: MapStationItem[];
}

export interface ForecastEntry {
  horizon_seconds?: number;
  horizon_minutes?: number;
  target_timestamp?: string | null;
  level_cm?: number | null;
  upper_bound_cm?: number | null;
  status?: string;
  reason?: string | null;
  algorithm?: string | null;
  [key: string]: unknown;
}

export interface InferenceResult {
  mode?: string;
  status?: string;
  reason?: string | null;
  runtime_mode?: string;
  data_source?: string;
  forecasts?: ForecastEntry[];
  feature_and_predict_ms?: number;
  ingest_ms?: number;
  [key: string]: unknown;
}

export interface TelemetryItem {
  type?: string;
  telemetry_id?: number;
  id?: number;
  device_id: string;
  boot_id?: string;
  sequence_no?: number;
  experiment_id?: string;
  scenario?: string | null;
  timestamp: string;
  server_timestamp?: string;
  device_timestamp?: string | null;
  timestamp_source?: string;
  water_level_cm: number;
  rain_rate_mmh: number;
  rain_interval_mm?: number;
  quality_status: "valid" | "stale" | "invalid" | string;
  quality_flags?: string[] | string;
  features?: Record<string, number> | null;
  inference?: InferenceResult | null;
  recovery?: {
    started_at: string;
    hold_seconds: number;
    release_below_cm: number;
    target_level: 0 | 1;
  } | null;
  alert_level?: number | null;
  alert_label?: string | null;
  alert_source?: string | null;
  main_factor?: string | null;
  safety_override?: boolean;
  is_live?: boolean;
  water_valid?: boolean;
  rain_valid?: boolean;
  warning_level_cm?: number | null;
  overflow_level_cm?: number | null;
  age_seconds?: number;
  received_age_seconds?: number;
  stale?: boolean;
  resync_required?: boolean;
  [key: string]: unknown;
}

export interface SnapshotResponse {
  device_id: string;
  runtime_mode: "real" | "demo";
  data_source: string;
  model_ready: boolean;
  server_timestamp: string;
  dashboard_refresh_seconds: number;
  last_received?: TelemetryItem | null;
  current_measurement?: TelemetryItem | null;
  current_inference?: TelemetryItem | null;
  last_successful_inference?: TelemetryItem | null;
  alert_state?: Record<string, unknown>;
  active_alert_episode?: AlertEpisode | null;
  device_liveness?: DeviceLiveness | null;
}

export interface HistoryResponse {
  device_id: string;
  items: TelemetryItem[];
}

export interface HealthResponse {
  status: string;
  simulation: boolean;
  runtime_mode: string;
  data_source: string;
  model_demo_approved: boolean;
  model_ready: boolean;
  model_version: string | null;
  model_promoted: boolean;
  forecast_horizons_seconds: number[];
  ai_config_hash: string;
  model_errors: Record<string, string>;
  selected_models: Record<string, unknown>;
  database: Record<string, number>;
  notification_latency: Record<string, number | null>;
  active_subscribers: number;
}

export type AuthKeyMode = "dashboard" | "device";

export interface StoredAuth {
  mode: AuthKeyMode;
  key: string;
}

export interface TelegramChannelSettings {
  enabled: boolean;
  token_configured: boolean;
  token_masked: string | null;
  chat_id: string;
  source: "db" | "env" | "none";
  updated_at: string | null;
}

export interface EmailChannelSettings {
  enabled: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  password_configured: boolean;
  email_from: string;
  email_to: string;
  source: "db" | "env" | "none";
  updated_at: string | null;
}

export interface NotificationSettingsResponse {
  telegram: TelegramChannelSettings;
  email: EmailChannelSettings;
}

export interface NotificationSettingsUpdate {
  telegram_enabled: boolean;
  telegram_bot_token?: string | null;
  clear_telegram_token?: boolean;
  telegram_chat_id?: string | null;
  email_enabled?: boolean;
  smtp_host?: string | null;
  smtp_port?: number | null;
  smtp_username?: string | null;
  smtp_password?: string | null;
  clear_smtp_password?: boolean;
  email_from?: string | null;
  email_to?: string | null;
}
