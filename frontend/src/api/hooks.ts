import { useEffect, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  fetchBootstrap,
  fetchHealth,
  fetchHistory,
  fetchSnapshot,
  fetchStationConfig,
  fetchStations,
  sendTestNotification,
  startExperiment,
  stopExperiment,
  updateStationConfig,
} from "./client";
import type {
  HistoryResponse,
  SnapshotResponse,
  StationConfigUpdate,
  StoredAuth,
  TelemetryItem,
} from "./types";

export type StreamState = "connecting" | "connected" | "error";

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
      void queryClient.invalidateQueries({ queryKey: ["station-config", deviceId] });
      void queryClient.invalidateQueries({ queryKey: ["snapshot", deviceId] });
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
  const [streamState, setStreamState] = useState<StreamState>("connecting");
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || !deviceId) {
      setStreamState("connecting");
      return;
    }

    const url = `/api/v2/stream/sse?device_id=${encodeURIComponent(deviceId)}`;
    const source = new EventSource(url);
    setStreamState("connecting");

    const onConnected = () => {
      setStreamState("connected");
    };

    const onTelemetry = (message: MessageEvent<string>) => {
      setStreamState("connected");
      setLastEventAt(Date.now());
      let event: TelemetryItem;
      try {
        event = JSON.parse(message.data) as TelemetryItem;
      } catch {
        return;
      }

      if (event.resync_required) {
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
              (event.telemetry_id && (row.telemetry_id === event.telemetry_id || row.id === event.telemetry_id)) ||
              (row.timestamp === event.timestamp && row.sequence_no === event.sequence_no),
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

    const onError = () => {
      setStreamState("error");
    };

    source.addEventListener("connected", onConnected);
    source.addEventListener("telemetry", onTelemetry);
    source.onerror = onError;

    return () => {
      source.removeEventListener("connected", onConnected);
      source.removeEventListener("telemetry", onTelemetry);
      source.close();
    };
  }, [deviceId, historyLimit, auth?.mode, auth?.key, enabled, queryClient]);

  return { streamState, lastEventAt };
}
