import { useEffect, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  fetchActiveAlerts,
  fetchAlertEpisodes,
  fetchBootstrap,
  fetchHealth,
  fetchDeliveries,
  fetchHistory,
  fetchMapStations,
  fetchNotificationSettings,
  fetchSnapshot,
  fetchStationConfig,
  fetchStations,
  pingTelegram,
  renameStationDeviceId,
  sendTestNotification,
  startExperiment,
  stopExperiment,
  updateNotificationSettings,
  updateStationConfig,
  updateStationLocation,
} from "./client";
import type {
  ActiveAlertsResponse,
  AlertEpisodeEvent,
  HistoryResponse,
  MapStationsResponse,
  NotificationSettingsUpdate,
  SnapshotResponse,
  StationConfigUpdate,
  StationLocationUpdate,
  StoredAuth,
  TelemetryItem,
} from "./types";
import {
  applyAlertEpisodeEvent,
  mergeSingleStationEpisode,
} from "../lib/operatorStatus";

export type StreamState = "idle" | "connecting" | "connected" | "error";

function getAuthKeyParts(auth: StoredAuth | null): [string, string] {
  return [auth?.mode ?? "none", auth?.key ?? ""];
}

export function useBootstrap() {
  return useQuery({
    queryKey: ["bootstrap"],
    queryFn: fetchBootstrap,
    staleTime: 60_000,
    retry: 1,
  });
}

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 10_000,
  });
}

export function useStations(auth: StoredAuth | null, enabled: boolean) {
  return useQuery({
    queryKey: ["stations", ...getAuthKeyParts(auth)],
    queryFn: () => fetchStations(auth),
    enabled,
    refetchInterval: 15_000,
    retry: false,
  });
}

export function useMapStations(
  auth: StoredAuth | null,
  enabled: boolean,
  fallbackRefreshMs: number | false,
) {
  return useQuery({
    queryKey: ["map-stations", ...getAuthKeyParts(auth)],
    queryFn: () => fetchMapStations(auth),
    enabled,
    refetchInterval: fallbackRefreshMs,
    retry: false,
  });
}

export function useActiveAlerts(
  auth: StoredAuth | null,
  enabled: boolean,
  fallbackRefreshMs: number | false,
) {
  return useQuery({
    queryKey: ["active-alerts", ...getAuthKeyParts(auth)],
    queryFn: () => fetchActiveAlerts(auth),
    enabled,
    refetchInterval: fallbackRefreshMs,
    retry: false,
  });
}

export function useAlertEpisodes(
  deviceId: string | undefined,
  limit: number,
  auth: StoredAuth | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["alert-episodes", deviceId ?? "all", limit, ...getAuthKeyParts(auth)],
    queryFn: () => fetchAlertEpisodes(deviceId, limit, auth),
    enabled,
    retry: false,
  });
}

export function useSnapshot(
  deviceId: string,
  auth: StoredAuth | null,
  enabled: boolean,
  fallbackRefreshMs: number | false,
) {
  return useQuery({
    queryKey: ["snapshot", deviceId, ...getAuthKeyParts(auth)],
    queryFn: () => fetchSnapshot(deviceId, auth),
    enabled: enabled && Boolean(deviceId),
    refetchInterval: fallbackRefreshMs,
    retry: false,
  });
}

export function useHistory(
  deviceId: string,
  limit: number,
  auth: StoredAuth | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["history", deviceId, limit, ...getAuthKeyParts(auth)],
    queryFn: () => fetchHistory(deviceId, limit, auth),
    enabled: enabled && Boolean(deviceId),
    retry: false,
  });
}

export function useStationConfig(
  deviceId: string,
  auth: StoredAuth | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["station-config", deviceId, ...getAuthKeyParts(auth)],
    queryFn: () => fetchStationConfig(deviceId, auth),
    enabled: enabled && Boolean(deviceId),
    retry: false,
  });
}

export function useUpdateStationConfig(
  deviceId: string,
  auth: StoredAuth | null,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: StationConfigUpdate) =>
      updateStationConfig(deviceId, payload, auth),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["stations"] });
      void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
      void queryClient.invalidateQueries({ queryKey: ["station-config", deviceId] });
      void queryClient.invalidateQueries({ queryKey: ["snapshot", deviceId] });
    },
  });
}

export function useUpdateStationLocation(auth: StoredAuth | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      deviceId,
      payload,
    }: {
      deviceId: string;
      payload: StationLocationUpdate;
    }) => updateStationLocation(deviceId, payload, auth),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["stations"] });
      void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
      void queryClient.invalidateQueries({
        queryKey: ["station-config", variables.deviceId],
      });
    },
  });
}

export function useRenameStationDeviceId(auth: StoredAuth | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      oldDeviceId,
      newDeviceId,
    }: {
      oldDeviceId: string;
      newDeviceId: string;
    }) => renameStationDeviceId(oldDeviceId, newDeviceId, auth),
    onSuccess: (_data, variables) => {
      queryClient.removeQueries({
        queryKey: ["station-config", variables.oldDeviceId],
      });
      queryClient.removeQueries({
        queryKey: ["snapshot", variables.oldDeviceId],
      });
      queryClient.removeQueries({
        queryKey: ["history", variables.oldDeviceId],
      });
      void queryClient.invalidateQueries({ queryKey: ["stations"] });
      void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
      void queryClient.invalidateQueries({ queryKey: ["active-alerts"] });
      void queryClient.invalidateQueries({ queryKey: ["alert-episodes"] });
    },
  });
}

export function useSendTestNotification(
  deviceId: string,
  auth: StoredAuth | null,
) {
  return useMutation({
    mutationFn: () => sendTestNotification(deviceId, auth),
  });
}

export function useNotificationSettings(
  auth: StoredAuth | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["notification-settings", ...getAuthKeyParts(auth)],
    queryFn: () => fetchNotificationSettings(auth),
    enabled,
    retry: false,
  });
}

export function useUpdateNotificationSettings(auth: StoredAuth | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: NotificationSettingsUpdate) =>
      updateNotificationSettings(payload, auth),
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["notification-settings", ...getAuthKeyParts(auth)],
        data,
      );
      void queryClient.invalidateQueries({ queryKey: ["notification-settings"] });
    },
  });
}

export function usePingTelegram(auth: StoredAuth | null) {
  return useMutation({
    mutationFn: (payload: { bot_token?: string | null; chat_id?: string | null }) =>
      pingTelegram(payload, auth),
  });
}

export function useStartExperiment(auth: StoredAuth | null) {
  return useMutation({
    mutationFn: (payload: {
      device_id: string;
      experiment_id: string;
      scenario: "normal" | "warning" | "danger" | "recovery";
    }) => startExperiment(payload, auth),
  });
}

export function useStopExperiment(auth: StoredAuth | null) {
  return useMutation({
    mutationFn: (deviceId: string) => stopExperiment(deviceId, auth),
  });
}

export function useTelemetryStream(
  deviceId: string,
  historyLimit: number,
  auth: StoredAuth | null,
  enabled: boolean,
): { streamState: StreamState; lastEventAt: number | null } {
  const queryClient = useQueryClient();
  const [streamState, setStreamState] = useState<StreamState>("idle");
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || !deviceId) {
      setStreamState("idle");
      return;
    }

    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let hasConnectedOnce = false;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/api/v2/stream/ws`;

    const handleAlertEpisodeEvent = (event: AlertEpisodeEvent) => {
      setStreamState("connected");
      setLastEventAt(Date.now());
      const authParts = getAuthKeyParts(auth);

      queryClient.setQueryData<ActiveAlertsResponse | undefined>(
        ["active-alerts", ...authParts],
        (prev) => {
          const currentItems = prev?.items ?? [];
          const nextItems = applyAlertEpisodeEvent(currentItems, event);
          return {
            server_timestamp: event.server_timestamp ?? new Date().toISOString(),
            items: nextItems,
          };
        },
      );

      queryClient.setQueryData<MapStationsResponse | undefined>(
        ["map-stations", ...authParts],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            server_timestamp: event.server_timestamp ?? prev.server_timestamp,
            items: prev.items.map((station) => {
              if (station.device_id !== event.device_id) return station;
              return {
                ...station,
                active_alert_episode: mergeSingleStationEpisode(
                  station.active_alert_episode,
                  event,
                ),
              };
            }),
          };
        },
      );

      if (event.device_id === deviceId) {
        queryClient.setQueryData<SnapshotResponse | undefined>(
          ["snapshot", deviceId, ...authParts],
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              server_timestamp: event.server_timestamp ?? prev.server_timestamp,
              active_alert_episode: mergeSingleStationEpisode(
                prev.active_alert_episode,
                event,
              ),
            };
          },
        );
      }

      if (event.action === "closed") {
        void queryClient.invalidateQueries({ queryKey: ["alert-episodes"] });
      }
    };

    const handleTelemetryEvent = (event: TelemetryItem) => {
      setStreamState("connected");
      setLastEventAt(Date.now());

      if (event.resync_required) {
        void queryClient.invalidateQueries({ queryKey: ["active-alerts"] });
        void queryClient.invalidateQueries({ queryKey: ["alert-episodes"] });
        void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
        void queryClient.invalidateQueries({ queryKey: ["snapshot", deviceId] });
        void queryClient.invalidateQueries({ queryKey: ["history", deviceId] });
        return;
      }

      const authParts = getAuthKeyParts(auth);
      const enriched: TelemetryItem = {
        ...event,
        age_seconds: 0,
        received_age_seconds: 0,
        stale: false,
      };

      queryClient.setQueryData<MapStationsResponse | undefined>(
        ["map-stations", ...authParts],
        (prev) => {
          if (!prev) return prev;
          const exists = prev.items.some((s) => s.device_id === event.device_id);
          if (!exists) {
            void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
            return prev;
          }
          return {
            ...prev,
            server_timestamp: event.server_timestamp ?? new Date().toISOString(),
            items: prev.items.map((station) => {
              if (station.device_id !== event.device_id) return station;
              return {
                ...station,
                last_seen_at: event.server_timestamp ?? station.last_seen_at,
                last_received: enriched,
                current_inference: event.is_live
                  ? enriched
                  : station.current_inference,
                current_measurement:
                  event.is_live && event.water_valid
                    ? enriched
                    : station.current_measurement,
                device_liveness: event.is_live
                  ? { online: true, last_seen_at: event.timestamp }
                  : station.device_liveness,
              };
            }),
          };
        },
      );

      if (event.device_id !== deviceId) return;

      queryClient.setQueryData<SnapshotResponse | undefined>(
        ["snapshot", deviceId, ...authParts],
        (prev) => {
          if (!prev) return prev;
          const next: SnapshotResponse = {
            ...prev,
            server_timestamp: event.server_timestamp ?? new Date().toISOString(),
            last_received: enriched,
          };
          if (event.is_live) {
            next.current_inference = enriched;
            next.device_liveness = { online: true, last_seen_at: event.timestamp };
          }
          if (event.is_live && event.water_valid) {
            next.current_measurement = enriched;
          }
          if (event.inference?.status === "ready") {
            next.last_successful_inference = enriched;
          }
          return next;
        },
      );

      queryClient.setQueryData<HistoryResponse | undefined>(
        ["history", deviceId, historyLimit, ...authParts],
        (prev) => {
          if (!prev) return prev;
          const existingIdx = prev.items.findIndex(
            (row) =>
              (event.telemetry_id &&
                (row.telemetry_id === event.telemetry_id ||
                  row.id === event.telemetry_id)) ||
              (row.timestamp === event.timestamp &&
                row.sequence_no === event.sequence_no),
          );
          if (existingIdx >= 0) {
            const copy = [...prev.items];
            copy[existingIdx] = enriched;
            return { ...prev, items: copy };
          }
          return {
            ...prev,
            items: [enriched, ...prev.items].slice(0, historyLimit),
          };
        },
      );
    };

    const connect = () => {
      if (disposed) return;
      setStreamState("connecting");
      socket = new WebSocket(url);

      socket.onopen = () => {
        if (disposed) return;
        setStreamState("connected");
        if (hasConnectedOnce) {
          void queryClient.invalidateQueries({ queryKey: ["active-alerts"] });
          void queryClient.invalidateQueries({ queryKey: ["alert-episodes"] });
          void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
          void queryClient.invalidateQueries({ queryKey: ["snapshot", deviceId] });
          void queryClient.invalidateQueries({ queryKey: ["history", deviceId] });
        }
        hasConnectedOnce = true;
        pingTimer = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send("ping");
          }
        }, 25_000);
      };

      socket.onmessage = (message: MessageEvent<string>) => {
        if (disposed || message.data === "pong") return;
        try {
          const parsed = JSON.parse(message.data) as TelemetryItem | AlertEpisodeEvent;
          if (parsed.type === "connected") {
            setStreamState("connected");
            return;
          }
          if (parsed.type === "alert_episode") {
            handleAlertEpisodeEvent(parsed as AlertEpisodeEvent);
            return;
          }
          if (parsed.type === "telemetry") {
            handleTelemetryEvent(parsed as TelemetryItem);
          }
        } catch {
          // Ignore malformed non-JSON frames.
        }
      };

      socket.onerror = () => {
        if (!disposed) setStreamState("error");
      };

      socket.onclose = () => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (disposed) return;
        setStreamState("error");
        reconnectTimer = window.setTimeout(connect, 2_000);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [deviceId, historyLimit, auth?.mode, auth?.key, enabled, queryClient]);

  return { streamState, lastEventAt };
}

export function useDeliveries(auth: StoredAuth | null) {
  return useQuery({
    queryKey: ["deliveries", ...getAuthKeyParts(auth)],
    queryFn: () => fetchDeliveries(auth),
    refetchInterval: 10_000,
    retry: false,
  });
}
