import type {
  AlertEpisode,
  AlertEpisodeEvent,
  TelemetryItem,
} from "../api/types";
import { formatVnEventTime } from "./format";

export type OperatorState = "waiting" | "stale" | "unknown" | "normal" | "warning" | "danger";

export interface OperatorStatus {
  state: OperatorState;
  label: string;
  title: string;
  action: string;
}

export interface StationZonePalette {
  bg: string;
  text: string;
  border: string;
  circleStroke: string;
  circleFill: string;
  dotClass: string;
  shortTag: string;
}

export interface StationMapZoneStatus {
  state: OperatorState;
  visualState: "normal" | "warning" | "danger" | "gray";
  isHeld: boolean;
  isDataLost: boolean;
  label: string;
  sublabel: string | null;
  reason: string | null;
  lastAlertSummary: {
    level: 1 | 2;
    label: string;
    timeText: string;
  } | null;
  palette: StationZonePalette;
}

export function getOperatorStatus(latest: TelemetryItem | null): OperatorStatus {
  if (!latest) return {
    state: "waiting",
    label: "Chưa có dữ liệu",
    title: "Đang chờ số đo đầu tiên",
    action: "Kiểm tra nguồn và kết nối thiết bị.",
  };
  if (latest.stale) return {
    state: "stale",
    label: "Dữ liệu đã cũ",
    title: "Chưa có số đo mới",
    action: "Kiểm tra kết nối thiết bị tại trạm.",
  };
  if (latest.alert_level === 2) return {
    state: "danger",
    label: "Nguy hiểm",
    title: latest.alert_source === "held" ? "Chưa đủ điều kiện hạ mức"
      : latest.safety_override || latest.alert_source === "sensor_rule"
        ? "Mực nước đã đạt mức tràn" : "Dự báo vượt mức tràn",
    action: "Kiểm tra hiện trường và kích hoạt ứng phó.",
  };
  if (latest.alert_level === 1) return {
    state: "warning",
    label: "Cảnh báo",
    title: latest.alert_source === "held" ? "Chưa đủ điều kiện hạ mức"
      : latest.alert_source === "model" ? "Dự báo vượt ngưỡng cảnh báo"
        : "Mực nước vượt ngưỡng cảnh báo",
    action: "Theo dõi sát diễn biến mực nước.",
  };
  if (latest.alert_level === 0) return {
    state: "normal",
    label: "Bình thường",
    title: "Mực nước trong ngưỡng an toàn",
    action: "Hệ thống đang theo dõi tự động.",
  };
  return {
    state: "unknown",
    label: "Chưa xác định",
    title: "Chưa đủ dữ liệu đánh giá",
    action: "Chờ đủ mẫu đo hợp lệ từ trạm.",
  };
}

// The clock previews progress. Only a new backend evaluation can lower the tag.
export function recoveryProgress(item: TelemetryItem | null, nowMs: number) {
  const hold = item?.recovery;
  if (!item || !hold || item.stale || item.is_live === false || item.quality_status !== "valid"
      || item.inference?.status !== "ready" || item.alert_level !== hold.target_level + 1
      || hold.hold_seconds <= 0) return null;
  const start = Date.parse(hold.started_at);
  if (!Number.isFinite(start)) return null;
  const elapsed = Math.min(hold.hold_seconds, Math.max(0, Math.floor((nowMs - start) / 1000)));
  return { ...hold, elapsed, remaining: hold.hold_seconds - elapsed };
}

function buildLastAlertSummary(activeEpisode?: AlertEpisode | null) {
  if (!activeEpisode || activeEpisode.status !== "active") return null;
  if (activeEpisode.alert_level !== 1 && activeEpisode.alert_level !== 2) return null;
  const level: 1 | 2 = activeEpisode.alert_level === 2 ? 2 : 1;
  return {
    level,
    label: level === 2 ? "Nguy hiểm" : "Cảnh báo",
    timeText: formatVnEventTime(activeEpisode.updated_at || activeEpisode.started_at),
  };
}

export function getStationMapZoneStatus(
  latest: TelemetryItem | null,
  activeEpisode?: AlertEpisode | null,
  options?: { offline?: boolean },
): StationMapZoneStatus {
  const isOffline = Boolean(options?.offline) && (!latest || Boolean(latest.stale));

  if (!latest || latest.stale || isOffline) {
    const state: OperatorState = !latest && !isOffline ? "waiting" : "stale";
    const label = isOffline
      ? "Mất kết nối"
      : latest?.stale
        ? "Dữ liệu đã cũ"
        : "Chưa có dữ liệu";
    const shortTag = isOffline
      ? "MẤT KẾT NỐI"
      : latest?.stale
        ? "DỮ LIỆU CŨ"
        : "CHƯA CÓ DỮ LIỆU";
    const reason = isOffline
      ? "Mất kết nối"
      : latest?.stale
        ? "Dữ liệu đã cũ"
        : "Chưa có dữ liệu";
    return {
      state,
      visualState: "gray",
      isHeld: false,
      isDataLost: Boolean(isOffline || latest?.stale),
      label,
      sublabel: null,
      reason,
      lastAlertSummary: buildLastAlertSummary(activeEpisode),
      palette: {
        bg: "#475569",
        text: "#FFFFFF",
        border: "#334155",
        circleStroke: "#64748B",
        circleFill: "#94A3B8",
        dotClass: "bg-slate-400",
        shortTag,
      },
    };
  }

  const isHeld = latest.alert_source === "held" && (latest.alert_level === 1 || latest.alert_level === 2);

  if (latest.alert_level === 2) {
    return {
      state: "danger",
      visualState: "danger",
      isHeld,
      isDataLost: false,
      label: "Nguy hiểm",
      sublabel: isHeld ? "Chưa đủ điều kiện hạ mức" : null,
      reason: null,
      lastAlertSummary: null,
      palette: {
        bg: "#DC2626",
        text: "#FFFFFF",
        border: "#991B1B",
        circleStroke: "#DC2626",
        circleFill: "#EF4444",
        dotClass: "bg-red-500",
        shortTag: "NGUY HIỂM",
      },
    };
  }

  if (latest.alert_level === 1) {
    return {
      state: "warning",
      visualState: "warning",
      isHeld,
      isDataLost: false,
      label: "Cảnh báo",
      sublabel: isHeld ? "Chưa đủ điều kiện hạ mức" : null,
      reason: null,
      lastAlertSummary: null,
      palette: {
        bg: "#D97706",
        text: "#FFFFFF",
        border: "#92400E",
        circleStroke: "#D97706",
        circleFill: "#F59E0B",
        dotClass: "bg-amber-500",
        shortTag: "CẢNH BÁO",
      },
    };
  }

  if (latest.alert_level === 0) {
    return {
      state: "normal",
      visualState: "normal",
      isHeld: false,
      isDataLost: false,
      label: "Bình thường",
      sublabel: null,
      reason: null,
      lastAlertSummary: null,
      palette: {
        bg: "#059669",
        text: "#FFFFFF",
        border: "#065F46",
        circleStroke: "#059669",
        circleFill: "#10B981",
        dotClass: "bg-emerald-500",
        shortTag: "BÌNH THƯỜNG",
      },
    };
  }

  return {
    state: "unknown",
    visualState: "gray",
    isHeld: false,
    isDataLost: false,
    label: "Chưa đủ dữ liệu",
    sublabel: null,
    reason: "Chưa đủ dữ liệu để đánh giá mức cảnh báo",
    lastAlertSummary: buildLastAlertSummary(activeEpisode),
    palette: {
      bg: "#475569",
      text: "#FFFFFF",
      border: "#334155",
      circleStroke: "#64748B",
      circleFill: "#94A3B8",
      dotClass: "bg-slate-400",
      shortTag: "CHƯA ĐỦ DỮ LIỆU",
    },
  };
}

const CARD_EPISODE_EVENT_TYPES = new Set([
  "escalation",
  "sensor_overflow",
  "surge_update",
  "recovery",
]);

function sortActiveEpisodes(items: AlertEpisode[]): AlertEpisode[] {
  return [...items].sort((a, b) => {
    if (b.alert_level !== a.alert_level) return b.alert_level - a.alert_level;
    const timeDiff = Date.parse(b.updated_at) - Date.parse(a.updated_at);
    if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
    return b.event_id - a.event_id;
  });
}

export function mergeSingleStationEpisode(
  existing: AlertEpisode | null | undefined,
  incoming: AlertEpisodeEvent,
): AlertEpisode | null {
  const ep = incoming.episode;
  if (!ep || ep.device_id !== incoming.device_id) {
    return existing ?? null;
  }
  if (!CARD_EPISODE_EVENT_TYPES.has(ep.event_type)) {
    return existing ?? null;
  }

  if (incoming.action === "closed" || ep.status === "closed") {
    if (!existing) return null;
    const closingId = ep.closing_event_id ?? ep.event_id;
    if (existing.episode_id !== ep.episode_id && closingId <= existing.event_id) {
      return existing;
    }
    if (closingId < existing.event_id) {
      return existing;
    }
    return null;
  }

  if (ep.status !== "active" || (ep.alert_level !== 1 && ep.alert_level !== 2)) {
    return existing ?? null;
  }

  if (existing) {
    if (ep.event_id <= existing.event_id) {
      return existing;
    }
    if (ep.episode_id === existing.episode_id) {
      return {
        ...ep,
        first_event_id: existing.first_event_id,
        started_at: existing.started_at,
      };
    }
  }

  return ep;
}

export function applyAlertEpisodeEvent(
  current: AlertEpisode[],
  incoming: AlertEpisodeEvent,
): AlertEpisode[] {
  if (!incoming || incoming.type !== "alert_episode" || !incoming.episode) {
    return current;
  }
  const existing = current.find((item) => item.device_id === incoming.device_id) ?? null;
  const merged = mergeSingleStationEpisode(existing, incoming);
  if (merged === existing) {
    return current;
  }
  const withoutDevice = current.filter((item) => item.device_id !== incoming.device_id);
  if (!merged) {
    return withoutDevice;
  }
  return sortActiveEpisodes([merged, ...withoutDevice]);
}
