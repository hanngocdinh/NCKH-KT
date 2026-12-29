import type { TelemetryItem } from "../api/types";

export type OperatorState = "waiting" | "stale" | "unknown" | "normal" | "warning" | "danger";

export interface OperatorStatus {
  state: OperatorState;
  label: string;
  title: string;
  action: string;
}

export function getOperatorStatus(latest: TelemetryItem | null): OperatorStatus {
  if (!latest) return {
    state: "waiting",
    label: "Chưa có dữ liệu",
    title: "Đang chờ số đo đầu tiên",
    action: "Kiểm tra thiết bị đã bật và đang gửi dữ liệu cho đúng trạm.",
  };
  if (latest.stale) return {
    state: "stale",
    label: "Dữ liệu đã cũ",
    title: "Chưa thể xác nhận tình trạng hiện tại",
    action: "Kiểm tra kết nối thiết bị và quan sát trực tiếp tại trạm nếu cần.",
  };
  if (latest.alert_level === 2) return {
    state: "danger",
    label: "Nguy hiểm",
    title: latest.alert_source === "held" ? "Chưa đủ điều kiện hạ mức nguy hiểm"
      : latest.safety_override || latest.alert_source === "sensor_rule"
        ? "Mực nước đã đạt mức tràn" : "Dự báo mực nước có thể đạt mức tràn",
    action: "Kiểm tra hiện trường ngay và thực hiện quy trình ứng phó của đơn vị.",
  };
  if (latest.alert_level === 1) return {
    state: "warning",
    label: "Cảnh báo",
    title: latest.alert_source === "held" ? "Đang duy trì mức cảnh báo"
      : latest.alert_source === "model" ? "Dự báo mực nước có thể đạt ngưỡng cảnh báo"
        : "Mực nước đang ở mức cảnh báo",
    action: "Theo dõi sát diễn biến và chuẩn bị phương án ứng phó.",
  };
  if (latest.alert_level === 0) return {
    state: "normal",
    label: "Trong ngưỡng",
    title: "Mực nước hiện trong ngưỡng theo dõi",
    action: "Tiếp tục theo dõi; cảnh báo sẽ cập nhật khi có mẫu mới.",
  };
  return {
    state: "unknown",
    label: "Chưa xác định",
    title: "Chưa đủ dữ liệu để đánh giá mức cảnh báo",
    action: "Theo dõi số đo và kiểm tra thiết bị nếu trạng thái này kéo dài.",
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
