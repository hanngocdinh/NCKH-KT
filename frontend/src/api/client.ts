import { loadUserSession } from "../lib/userAuth";
import type {
  ActiveAlertsResponse,
  AlertEpisodesResponse,
  BootstrapInfo,
  HealthResponse,
  HistoryResponse,
  MapStationsResponse,
  NotificationSettingsResponse,
  NotificationSettingsUpdate,
  SnapshotResponse,
  StationConfig,
  StationConfigUpdate,
  StationLocationUpdate,
  StationsResponse,
  StoredAuth,
} from "./types";

const AUTH_STORAGE_KEY = "mini_flood_api_auth";
const API_BASE = "/api/v2";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

export function loadStoredAuth(): StoredAuth | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (
      typeof parsed.key === "string" &&
      parsed.key.trim() &&
      (parsed.mode === "dashboard" || parsed.mode === "device")
    ) {
      return { mode: parsed.mode, key: parsed.key.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredAuth(auth: StoredAuth | null): void {
  try {
    if (!auth || !auth.key.trim()) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ mode: auth.mode, key: auth.key.trim() }),
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

function authHeaders(auth: StoredAuth | null): Record<string, string> {
  const headers: Record<string, string> = {};
  const sessionToken = loadUserSession()?.token;
  if (sessionToken) {
    headers["X-Auth-Token"] = sessionToken;
  }
  if (auth?.key) {
    if (auth.mode === "device") {
      headers["X-Device-Key"] = auth.key;
    } else {
      headers["X-Dashboard-Key"] = auth.key;
    }
  }
  return headers;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  auth: StoredAuth | null = loadStoredAuth(),
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders(auth),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body?.detail === "string") {
        detail = body.detail;
      } else if (body?.detail) {
        detail = JSON.stringify(body.detail);
      }
    } catch {
      // Keep status message fallback.
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export function fetchBootstrap(): Promise<BootstrapInfo> {
  return requestJson<BootstrapInfo>("/ui/bootstrap", {}, null);
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health", {}, null);
}

export function fetchStations(auth: StoredAuth | null): Promise<StationsResponse> {
  return requestJson<StationsResponse>("/stations", {}, auth);
}

export function fetchMapStations(
  auth: StoredAuth | null,
): Promise<MapStationsResponse> {
  return requestJson<MapStationsResponse>("/map/stations", {}, auth);
}

export function fetchActiveAlerts(
  auth: StoredAuth | null,
  deviceId?: string,
): Promise<ActiveAlertsResponse> {
  const qs = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : "";
  return requestJson<ActiveAlertsResponse>(`/alerts/active${qs}`, {}, auth);
}

export function fetchAlertEpisodes(
  deviceId: string | undefined,
  limit: number,
  auth: StoredAuth | null,
): Promise<AlertEpisodesResponse> {
  const params = new URLSearchParams();
  if (deviceId) params.set("device_id", deviceId);
  params.set("limit", String(limit));
  return requestJson<AlertEpisodesResponse>(`/alerts/episodes?${params.toString()}`, {}, auth);
}

export function updateStationLocation(
  deviceId: string,
  payload: StationLocationUpdate,
  auth: StoredAuth | null,
): Promise<StationConfig> {
  return requestJson<StationConfig>(
    `/stations/${encodeURIComponent(deviceId)}/location`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
    auth,
  );
}

export function renameStationDeviceId(
  oldDeviceId: string,
  newDeviceId: string,
  auth: StoredAuth | null,
): Promise<{ old_device_id: string; new_device_id: string; station: StationConfig }> {
  return requestJson<{
    old_device_id: string;
    new_device_id: string;
    station: StationConfig;
  }>(
    `/stations/${encodeURIComponent(oldDeviceId)}/rename`,
    {
      method: "POST",
      body: JSON.stringify({ new_device_id: newDeviceId }),
    },
    auth,
  );
}

export function fetchSnapshot(
  deviceId: string,
  auth: StoredAuth | null,
): Promise<SnapshotResponse> {
  return requestJson<SnapshotResponse>(
    `/stations/${encodeURIComponent(deviceId)}/snapshot`,
    {},
    auth,
  );
}

export function fetchHistory(
  deviceId: string,
  limit: number,
  auth: StoredAuth | null,
): Promise<HistoryResponse> {
  return requestJson<HistoryResponse>(
    `/stations/${encodeURIComponent(deviceId)}/history?limit=${limit}`,
    {},
    auth,
  );
}

export async function fetchStationConfig(
  deviceId: string,
  auth: StoredAuth | null,
): Promise<StationConfig | null> {
  try {
    return await requestJson<StationConfig>(
      `/stations/${encodeURIComponent(deviceId)}/config`,
      {},
      auth,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export function updateStationConfig(
  deviceId: string,
  payload: StationConfigUpdate,
  auth: StoredAuth | null,
): Promise<StationConfig> {
  return requestJson<StationConfig>(
    `/stations/${encodeURIComponent(deviceId)}/config`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
    auth,
  );
}

export function sendTestNotification(
  deviceId: string,
  auth: StoredAuth | null,
): Promise<{ queued: boolean; alert_id: number | null }> {
  return requestJson<{ queued: boolean; alert_id: number | null }>(
    `/notifications/test?device_id=${encodeURIComponent(deviceId)}`,
    { method: "POST" },
    auth,
  );
}

export function fetchNotificationSettings(
  auth: StoredAuth | null,
): Promise<NotificationSettingsResponse> {
  return requestJson<NotificationSettingsResponse>("/notifications/config", {}, auth);
}

export function updateNotificationSettings(
  payload: NotificationSettingsUpdate,
  auth: StoredAuth | null,
): Promise<NotificationSettingsResponse> {
  return requestJson<NotificationSettingsResponse>(
    "/notifications/config",
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
    auth,
  );
}

export function pingTelegram(
  payload: { bot_token?: string | null; chat_id?: string | null },
  auth: StoredAuth | null,
): Promise<{ ok: boolean; detail: string }> {
  return requestJson<{ ok: boolean; detail: string }>(
    "/notifications/telegram/ping",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    auth,
  );
}

export function startExperiment(
  payload: {
    device_id: string;
    experiment_id: string;
    scenario: "normal" | "warning" | "danger" | "recovery";
  },
  auth: StoredAuth | null,
): Promise<{ active: boolean; device_id: string; experiment_id: string; scenario: string }> {
  return requestJson(
    "/experiments/start",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    auth,
  );
}

export function stopExperiment(
  deviceId: string,
  auth: StoredAuth | null,
): Promise<{ active: boolean; device_id: string }> {
  return requestJson(
    `/experiments/stop?device_id=${encodeURIComponent(deviceId)}`,
    { method: "POST" },
    auth,
  );
}

export async function downloadExperimentsCsv(
  deviceId: string,
  auth: StoredAuth | null,
): Promise<void> {
  const response = await fetch(
    `${API_BASE}/experiments/export.csv?device_id=${encodeURIComponent(deviceId)}`,
    { headers: authHeaders(auth) },
  );
  if (!response.ok) {
    throw new ApiError(response.status, `Không xuất được CSV (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `telemetry_${deviceId}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function fetchDeliveries(auth: StoredAuth | null) {
  return requestJson<{
    worker: boolean;
    telegram_only: boolean;
    items: Array<{device_id: string; event_type: string; created_at: string;
      channel: string; status: string; attempt_count: number}>;
  }>("/notifications/deliveries", {}, auth);
}
