const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

export function formatVnTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatVnDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatVnEventTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: VN_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")}:${get("second")} · ${get("day")}/${get("month")}/${get("year")}`;
}

export function formatRelativeSeconds(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "Chưa có dữ liệu";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "—";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 5) return "Vừa cập nhật";
  if (diffSec < 60) return `${diffSec} giây trước`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}

export function describeRainRate(mmh: number): string {
  if (mmh <= 0.1) return "Không mưa";
  if (mmh < 10) return "Mưa nhẹ";
  if (mmh < 30) return "Mưa vừa";
  return "Mưa lớn";
}

export function formatStationDisplayName(
  deviceId: string,
  displayName?: string | null,
): string {
  const trimmedName = displayName?.trim();
  if (trimmedName) return trimmedName;

  const trimmedId = deviceId.trim();
  if (!trimmedId) return "Trạm quan trắc";

  const defaultMatch = trimmedId.match(
    /^(?:mini[-_]?flood[-_]?)?station[-_]?(\d+)$/i,
  );
  if (defaultMatch) {
    return `Trạm quan trắc số ${defaultMatch[1]}`;
  }

  if (/^[a-z0-9_-]+$/i.test(trimmedId) && /[-_]/.test(trimmedId)) {
    const cleaned = trimmedId.replace(/[-_]+/g, " ").trim();
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }

  return trimmedId;
}

export function formatQualityLabel(status: string | null | undefined): string {
  if (status === "valid") return "Đạt chuẩn";
  if (status === "stale") return "Đã cũ";
  if (status === "invalid") return "Cần kiểm tra";
  return "Chưa rõ";
}
