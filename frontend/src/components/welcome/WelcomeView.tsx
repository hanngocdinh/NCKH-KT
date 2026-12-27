import { Fragment, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  CloudRain,
  Compass,
  LocateFixed,
  LogIn,
  Map as MapIcon,
  MapPin,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Waves,
} from "lucide-react";
import type { MapStationItem, TelemetryItem } from "../../api/types";
import type { ValidatedForecast } from "../../lib/forecast";
import { formatStationDisplayName } from "../../lib/format";
import { getOperatorStatus, type OperatorStatus } from "../../lib/operatorStatus";
import type { AuthUser } from "../../lib/userAuth";
import { MiniStationMap, type MiniMapPin } from "../map/MiniStationMap";

interface WelcomeViewProps {
  currentUser: AuthUser | null;
  deviceId: string;
  stationDisplayName?: string;
  stations: MapStationItem[];
  liveMaxAgeSeconds: number;
  latest: TelemetryItem | null;
  measurement: TelemetryItem | null;
  operatorStatus: OperatorStatus;
  forecasts: Record<number, ValidatedForecast>;
  warningLevelCm: number;
  overflowLevelCm: number;
  runtimeMode: "real" | "demo";
  onOpenAuth: () => void;
  onOpenMap: () => void;
  onOpenStationDetail: () => void;
}

type PreviewTab = "chart" | "alerts";

const PIPELINE = [
  { Icon: Radio, label: "Ghi nhận tại điểm đo", note: "Theo dõi mưa & mực nước liên tục" },
  { Icon: Compass, label: "Tổng hợp thông tin", note: "Cập nhật tình hình theo khu vực" },
  { Icon: TrendingUp, label: "Đánh giá xu hướng", note: "Nhận biết sớm khi nước đang dâng" },
  { Icon: ShieldCheck, label: "Gửi cảnh báo kịp thời", note: "Hiển thị bản đồ & gửi thông báo" },
] as const;

function isStale(
  item: TelemetryItem | null | undefined,
  maxAgeSeconds: number,
): boolean {
  if (!item) return false;
  if (item.stale) return true;
  const ts = Date.parse(item.timestamp);
  return !Number.isNaN(ts) && Date.now() - ts > maxAgeSeconds * 1000;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "Chào buổi sáng";
  if (hour >= 11 && hour < 14) return "Chào buổi trưa";
  if (hour >= 14 && hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

function WaveUnderline() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 12"
      fill="none"
      preserveAspectRatio="none"
      className="pointer-events-none absolute -bottom-1.5 left-0 h-2.5 w-full text-obs-accent/45"
    >
      <path
        d="M2 8.5C52 2.5 118 2.5 168 7.5C204 11 234 9.5 258 4.5"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WelcomeView({
  currentUser,
  deviceId,
  stationDisplayName,
  stations,
  liveMaxAgeSeconds,
  latest,
  measurement,
  operatorStatus,
  forecasts,
  warningLevelCm,
  overflowLevelCm,
  onOpenAuth,
  onOpenMap,
  onOpenStationDetail,
}: WelcomeViewProps) {
  const [tab, setTab] = useState<PreviewTab>("chart");

  const isAuthenticated = Boolean(currentUser);
  const displayName = currentUser?.display_name?.trim() || currentUser?.username || "";
  const stationName = formatStationDisplayName(deviceId, stationDisplayName);
  const liveWater = isAuthenticated ? (measurement?.water_level_cm ?? null) : null;
  const liveRain =
    isAuthenticated && latest && latest.rain_valid ? latest.rain_rate_mmh : null;
  const f60 = isAuthenticated ? (forecasts[60]?.level_cm ?? null) : null;
  const timeGreeting = getTimeGreeting();

  const pins = useMemo<MiniMapPin[]>(() => {
    if (!isAuthenticated) return [];
    const result: MiniMapPin[] = [];
    for (const st of stations) {
      if (typeof st.latitude !== "number" || typeof st.longitude !== "number") {
        continue;
      }
      const raw = st.current_inference ?? st.last_received ?? null;
      const evaluated =
        raw && isStale(raw, liveMaxAgeSeconds) && !raw.stale
          ? { ...raw, stale: true }
          : raw;
      result.push({
        id: st.device_id,
        name: formatStationDisplayName(st.device_id, st.display_name),
        lat: st.latitude,
        lng: st.longitude,
        state: getOperatorStatus(evaluated).state,
      });
    }
    return result;
  }, [isAuthenticated, stations, liveMaxAgeSeconds]);

  const statusDot =
    operatorStatus.state === "danger"
      ? "bg-red-500"
      : operatorStatus.state === "warning"
        ? "bg-amber-500"
        : operatorStatus.state === "normal"
          ? "bg-emerald-500"
          : "bg-slate-400";

  const scrollToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" });
  };

  const stationCount = Math.max(stations.length, 1);

  return (
    <>
      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* CỤM 1 — Hero: Khác biệt rõ giữa Chưa đăng nhập (Chào mời) & Đã đăng nhập (Chào mừng quay trở lại) */}
        <section
          aria-labelledby="welcome-hero"
          className="relative overflow-hidden rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_12px_rgba(28,43,51,0.04)] sm:p-8 lg:p-10"
          style={{
            backgroundImage:
              "radial-gradient(rgba(96, 103, 112, 0.12) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        >
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Left: Pitch / Welcome Back */}
            <div className="animate-station-enter flex flex-col gap-5 lg:col-span-5">
              {isAuthenticated ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-obs-accent/20 bg-obs-accent-subtle px-3 py-1 text-xs font-semibold text-obs-accent">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{timeGreeting}</span>
                  </span>
                  <div className="inline-flex items-center gap-2 rounded-full border border-obs-border bg-obs-surface px-3 py-1 text-xs font-medium text-obs-primary shadow-2xs">
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      {operatorStatus.state === "normal" && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      )}
                      <span className={`relative inline-flex h-2 w-2 rounded-full ${statusDot}`} />
                    </span>
                    <span>{operatorStatus.label}</span>
                    <span className="text-obs-secondary">·</span>
                    <span className="max-w-40 truncate text-[11px] font-medium text-obs-secondary">
                      {stationName}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="inline-flex w-fit items-center gap-2 rounded-full border border-obs-accent/20 bg-obs-accent-subtle px-3.5 py-1.5 text-xs font-semibold text-obs-accent">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-obs-accent opacity-65" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-obs-accent" />
                  </span>
                  <span>Cổng thông tin cảnh báo ngập sớm</span>
                </div>
              )}

              {isAuthenticated ? (
                <h2
                  id="welcome-hero"
                  className="text-balance text-[1.95rem] font-extrabold leading-[1.14] tracking-[-0.03em] text-obs-primary sm:text-[2.45rem]"
                >
                  Chào mừng quay trở lại,{" "}
                  <span className="relative inline-block pb-1 text-obs-accent">
                    {displayName}!
                    <WaveUnderline />
                  </span>
                </h2>
              ) : (
                <h2
                  id="welcome-hero"
                  className="text-balance text-[1.95rem] font-extrabold leading-[1.12] tracking-[-0.03em] text-obs-primary sm:text-[2.5rem]"
                >
                  Chủ động trước mọi cơn mưa,{" "}
                  <span className="relative inline-block pb-1 text-obs-accent">
                    an tâm trên từng tuyến đường.
                    <WaveUnderline />
                  </span>
                </h2>
              )}

              <p className="max-w-md text-sm leading-relaxed text-obs-secondary sm:text-[0.98rem]">
                {isAuthenticated
                  ? "Tình hình mưa và mực nước tại các khu vực đang được cập nhật liên tục. Mở bản đồ để quan sát nhanh hoặc xem diễn biến chi tiết ngay lúc này."
                  : "Theo dõi tình hình mưa, mực nước tại các khu vực quanh bạn theo thời gian thực và nhận cảnh báo kịp thời trước khi xảy ra ngập úng."}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {isAuthenticated ? (
                  <>
                    <button
                      type="button"
                      onClick={onOpenMap}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-obs-md bg-obs-accent px-5 text-sm font-semibold text-obs-on-accent shadow-[0_4px_14px_rgba(8,102,255,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95"
                    >
                      <MapIcon className="h-4 w-4" aria-hidden="true" />
                      <span>Mở Bản đồ</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onOpenStationDetail}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-surface px-4 text-sm font-semibold text-obs-primary transition-colors duration-200 hover:border-obs-accent/40 hover:bg-obs-bg"
                    >
                      <BarChart3 className="h-4 w-4" aria-hidden="true" />
                      <span>Chi tiết trạm</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-obs-md bg-obs-accent px-5 text-sm font-semibold text-obs-on-accent shadow-[0_4px_14px_rgba(8,102,255,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>Đăng nhập để theo dõi</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection("welcome-features")}
                      className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-obs-md border border-obs-border bg-obs-surface px-4 text-sm font-semibold text-obs-primary transition-colors duration-200 hover:border-obs-accent/40 hover:bg-obs-bg"
                    >
                      <span>Khám phá tính năng</span>
                    </button>
                  </>
                )}
              </div>

              {/* Compact Key Highlights Strip */}
              {isAuthenticated ? (
                <dl className="mt-2 grid grid-cols-3 gap-4 border-t border-obs-border pt-5">
                  <div>
                    <dt className="text-[11px] font-medium text-obs-secondary">
                      Điểm theo dõi
                    </dt>
                    <dd className="font-display mt-0.5 text-lg text-obs-primary">
                      {stationCount} trạm
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-obs-secondary">
                      Trạng thái
                    </dt>
                    <dd className="font-display mt-0.5 truncate text-lg text-obs-primary">
                      {operatorStatus.label}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-obs-secondary">
                      Mực nước
                    </dt>
                    <dd className="font-display mt-0.5 text-lg text-obs-primary">
                      {liveWater !== null ? `${liveWater.toFixed(1)} cm` : "Chờ đo"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <dl className="mt-2 grid grid-cols-3 gap-4 border-t border-obs-border pt-5">
                  <div>
                    <dt className="text-[11px] font-medium text-obs-secondary">
                      Theo dõi
                    </dt>
                    <dd className="font-display mt-0.5 text-base text-obs-primary sm:text-lg">
                      Liên tục 24/7
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-obs-secondary">
                      Cảnh báo
                    </dt>
                    <dd className="font-display mt-0.5 text-base text-obs-primary sm:text-lg">
                      Sớm &amp; rõ ràng
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-obs-secondary">
                      Thông báo
                    </dt>
                    <dd className="font-display mt-0.5 text-base text-obs-primary sm:text-lg">
                      Đa kênh
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            {/* Right: Elevated Dashboard Preview */}
            <div className="overflow-hidden rounded-2xl border border-obs-border bg-obs-surface shadow-[0_12px_36px_rgba(28,43,51,0.08)] lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obs-border bg-obs-bg/80 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-obs-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-obs-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-obs-border" />
                  </span>
                  <span className="ml-1 rounded bg-obs-surface px-2 py-0.5 text-[11px] font-medium text-obs-secondary">
                    {isAuthenticated ? stationName : "Minh hoạ giao diện theo dõi"}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Xem trước giao diện theo dõi"
                  className="inline-flex rounded-obs-sm border border-obs-border bg-obs-surface p-0.5 text-[11px]"
                >
                  {(
                    [
                      { key: "chart", label: "Biểu đồ mực nước" },
                      { key: "alerts", label: "Mức cảnh báo" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={tab === item.key}
                      onClick={() => setTab(item.key)}
                      className={`cursor-pointer rounded-[4px] px-2.5 py-1 font-semibold transition-colors duration-200 ${
                        tab === item.key
                          ? "bg-obs-accent text-obs-on-accent"
                          : "text-obs-secondary hover:text-obs-primary"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3.5 p-4 sm:p-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-obs-border bg-obs-bg/70 p-3">
                    <div className="text-[11px] font-semibold text-obs-secondary">
                      Mực nước
                    </div>
                    <div className="font-display mt-1 text-xl text-obs-primary">
                      {liveWater !== null ? `${liveWater.toFixed(1)} cm` : "18.4 cm"}
                    </div>
                    <div className="mt-0.5 text-[10px] text-obs-secondary">
                      {liveWater !== null ? "Đang cập nhật" : "Đang ổn định"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-obs-border bg-obs-bg/70 p-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-obs-secondary">
                      <span>Lượng mưa</span>
                      <CloudRain className="h-3 w-3 text-obs-secondary" aria-hidden="true" />
                    </div>
                    <div className="font-display mt-1 text-xl text-obs-primary">
                      {liveRain !== null ? `${liveRain.toFixed(1)} mm/h` : "12.0 mm/h"}
                    </div>
                    <div className="mt-0.5 text-[10px] text-obs-secondary">
                      {liveRain !== null ? "Tại điểm đo" : "Mưa vừa"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-obs-accent/25 bg-obs-accent-subtle p-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-obs-accent">
                      <span>Xu hướng sắp tới</span>
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    </div>
                    <div className="font-display mt-1 text-xl text-obs-primary">
                      {f60 !== null ? `${f60.toFixed(1)} cm` : "22.6 cm"}
                    </div>
                    <div className="mt-0.5 text-[10px] text-obs-secondary">
                      {f60 !== null ? "Ước tính sắp tới" : "Đang dâng nhẹ"}
                    </div>
                  </div>
                </div>

                {tab === "chart" ? (
                  <div className="rounded-xl border border-obs-border bg-obs-surface p-3.5">
                    <div className="mb-2 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-obs-primary">
                        Diễn biến mực nước &amp; xu hướng sắp tới
                      </span>
                      <div className="flex items-center gap-3 text-[10px] font-medium text-obs-secondary">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-0.5 w-3 bg-obs-accent" /> Thực tế
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-0.5 w-3 border-t-2 border-dashed border-obs-primary" /> Xu hướng
                        </span>
                      </div>
                    </div>
                    <svg
                      viewBox="0 0 460 130"
                      className="h-32 w-full"
                      role="img"
                      aria-label="Minh hoạ biểu đồ diễn biến mực nước và xu hướng sắp tới"
                    >
                      <line x1="0" y1="20" x2="460" y2="20" stroke="#DC2626" strokeWidth="1" strokeDasharray="4 4" opacity="0.55" />
                      <text x="6" y="15" fontSize="9.5" fill="#B91C1C" fontWeight="600">
                        {isAuthenticated ? `Mức nguy hiểm (${overflowLevelCm} cm)` : "Mức nguy hiểm"}
                      </text>
                      <line x1="0" y1="50" x2="460" y2="50" stroke="#D97706" strokeWidth="1" strokeDasharray="4 4" opacity="0.65" />
                      <text x="6" y="45" fontSize="9.5" fill="#B45309" fontWeight="600">
                        {isAuthenticated ? `Mức cảnh báo (${warningLevelCm} cm)` : "Mức cảnh báo"}
                      </text>
                      {[35, 75, 115, 155, 195, 235, 275, 315].map((x, idx) => {
                        const h = [10, 14, 18, 25, 21, 28, 26, 22][idx];
                        return (
                          <rect
                            key={x}
                            x={x - 5}
                            y={122 - h}
                            width="10"
                            height={h}
                            rx="2"
                            fill="#606770"
                            opacity="0.16"
                          />
                        );
                      })}
                      <path d="M 10 104 L 55 100 L 100 94 L 145 90 L 190 82 L 235 75 L 280 69 L 320 62 L 320 122 L 10 122 Z" fill="#0866FF" opacity="0.08" />
                      <path d="M 10 104 L 55 100 L 100 94 L 145 90 L 190 82 L 235 75 L 280 69 L 320 62" fill="none" stroke="#0866FF" strokeWidth="2.5" strokeLinecap="round" />
                      <path d="M 320 62 L 365 55 L 405 49 L 445 42" fill="none" stroke="#1C2B33" strokeWidth="2" strokeDasharray="5 4" />
                      <circle cx="320" cy="62" r="4" fill="#0866FF" />
                      <circle cx="445" cy="42" r="3.5" fill="#D97706" />
                    </svg>
                  </div>
                ) : (
                  <div className="rounded-xl border border-obs-border bg-obs-surface p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-obs-primary">
                        Mức cảnh báo theo từng khu vực
                      </span>
                      <span className="text-[11px] font-medium text-obs-secondary">
                        An toàn · Cảnh báo · Nguy hiểm
                      </span>
                    </div>
                    <div className="relative mt-3 h-2.5 w-full rounded-full bg-obs-elevated">
                      <div
                        className="h-full rounded-full bg-obs-accent transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(6, ((liveWater ?? 18) / (overflowLevelCm * 1.25)) * 100),
                          )}%`,
                        }}
                      />
                      <span className="absolute -top-1 h-4.5 w-0.5 bg-amber-500" style={{ left: "60%" }} />
                      <span className="absolute -top-1 h-4.5 w-0.5 bg-red-500" style={{ left: "80%" }} />
                    </div>
                    <p className="mt-3 text-xs text-obs-secondary">
                      Hiển thị rõ ràng mức độ an toàn của từng khu vực và tự động gửi thông báo kịp thời khi mực nước dâng cao.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* CỤM 2 — Bản đồ cảnh báo lũ lụt (CHỈ hiển thị khi đã đăng nhập) */}
        {isAuthenticated && (
          <>
            <div role="separator" className="h-px bg-obs-border/70" />

            <section
              aria-labelledby="welcome-map"
              className="rounded-2xl border border-obs-border bg-obs-surface p-5 shadow-[0_2px_12px_rgba(28,43,51,0.04)] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold tracking-wide text-obs-accent uppercase">
                      Bản đồ trực tuyến
                    </div>
                    <h3 id="welcome-map" className="text-lg font-semibold text-obs-primary">
                      Bản đồ cảnh báo lũ lụt
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenMap}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-obs-md border border-obs-border bg-obs-surface px-4 text-xs font-semibold text-obs-accent transition-colors duration-200 hover:border-obs-accent/40 hover:bg-obs-accent-subtle"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mở bản đồ &amp; xem vị trí của bạn</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="relative mt-4 h-80 sm:h-96">
                <MiniStationMap pins={pins} onOpenFullMap={onOpenMap} />
              </div>
            </section>
          </>
        )}

        <div role="separator" className="h-px bg-obs-border/70" />

        {/* CỤM 3 — Bento Grid Giới thiệu sản phẩm (ngôn ngữ thân thiện, bỏ từ kỹ thuật) */}
        <section id="welcome-features" aria-labelledby="welcome-features-heading" className="space-y-4">
          <div className="px-1">
            <div className="text-[11px] font-semibold tracking-wide text-obs-accent uppercase">
              Giới thiệu sản phẩm
            </div>
            <h3
              id="welcome-features-heading"
              className="mt-0.5 text-lg font-semibold text-obs-primary sm:text-xl"
            >
              Hệ thống giúp bạn theo dõi những gì?
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Bento 1 (Wide 7) */}
            <div className="flex flex-col justify-between rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_8px_rgba(28,43,51,0.03)] transition-colors duration-200 hover:border-obs-accent/40 md:col-span-7">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
                  <Radio className="h-5 w-5" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-base font-semibold text-obs-primary">
                  Cập nhật tình hình mưa &amp; mực nước liên tục
                </h4>
                <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-obs-secondary">
                  Theo dõi sát sao diễn biến mưa và mực nước tại các điểm quan trắc
                  theo thời gian thực, giúp bạn nắm rõ tình hình khu vực bất cứ lúc nào.
                </p>
              </div>
            </div>

            {/* Bento 2 (5) */}
            <div className="flex flex-col justify-between rounded-2xl border border-obs-accent/25 bg-obs-surface p-6 shadow-[0_2px_8px_rgba(8,102,255,0.05)] transition-colors duration-200 hover:border-obs-accent/50 md:col-span-5">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-base font-semibold text-obs-primary">
                  Nhận biết sớm nguy cơ nước dâng
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-obs-secondary">
                  Đánh giá tốc độ nước lên kết hợp tình hình mưa để cảnh báo sớm
                  trước khi nước vượt mức an toàn.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs font-semibold">
                <span className="rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-emerald-700">
                  Ổn định
                </span>
                <span className="rounded-lg border border-amber-200 bg-amber-50 py-1.5 text-amber-700">
                  Cảnh báo
                </span>
                <span className="rounded-lg border border-red-200 bg-red-50 py-1.5 text-red-700">
                  Nguy hiểm
                </span>
              </div>
            </div>

            {/* Bento 3 (5) */}
            <div className="flex flex-col justify-between rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_8px_rgba(28,43,51,0.03)] transition-colors duration-200 hover:border-obs-accent/40 md:col-span-5">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
                  <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-base font-semibold text-obs-primary">
                  Mức cảnh báo riêng theo từng khu vực
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-obs-secondary">
                  Mỗi vị trí theo dõi đều được thiết lập mức cảnh báo phù hợp với
                  địa hình thực tế, giúp người xem nhận biết mức độ an toàn thật trực quan.
                </p>
              </div>
              <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-obs-elevated">
                <div className="w-[55%] bg-emerald-500" />
                <div className="w-[25%] bg-amber-500" />
                <div className="flex-1 bg-red-500" />
              </div>
            </div>

            {/* Bento 4 (Wide 7) */}
            <div className="flex flex-col justify-between rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_8px_rgba(28,43,51,0.03)] transition-colors duration-200 hover:border-obs-accent/40 md:col-span-7">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
                  <BellRing className="h-5 w-5" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-base font-semibold text-obs-primary">
                  Thông báo kịp thời qua nhiều kênh
                </h4>
                <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-obs-secondary">
                  Hiển thị trực tiếp trên bản đồ cảnh báo lũ lụt, đồng thời tự động
                  gửi tin nhắn qua Telegram và Email ngay khi khu vực có nguy cơ ngập.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div role="separator" className="h-px bg-obs-border/70" />

        {/* CỤM 4 — Quy trình hoạt động 4 bước đơn giản */}
        <section
          id="welcome-pipeline"
          aria-labelledby="welcome-pipeline-heading"
          className="rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_12px_rgba(28,43,51,0.04)] sm:p-7"
        >
          <div className="text-[11px] font-semibold tracking-wide text-obs-accent uppercase">
            Quy trình hoạt động
          </div>
          <h3 id="welcome-pipeline-heading" className="mt-0.5 text-lg font-semibold text-obs-primary">
            Cách hệ thống hoạt động
          </h3>

          <ol className="mt-5 flex flex-col gap-2.5 lg:flex-row lg:items-stretch">
            {PIPELINE.map(({ Icon, label, note }, index) => (
              <Fragment key={label}>
                <li className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-obs-border bg-obs-bg/70 p-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-obs-border bg-obs-surface text-obs-accent shadow-2xs">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold tracking-wide text-obs-accent uppercase">
                      Bước {index + 1}
                    </div>
                    <div className="truncate text-sm font-semibold text-obs-primary">
                      {label}
                    </div>
                    <div className="truncate text-xs text-obs-secondary">{note}</div>
                  </div>
                </li>
                {index < PIPELINE.length - 1 && (
                  <li
                    aria-hidden="true"
                    className="flex shrink-0 items-center justify-center text-obs-accent"
                  >
                    <ArrowRight className="h-4 w-4 rotate-90 lg:rotate-0" />
                  </li>
                )}
              </Fragment>
            ))}
          </ol>
        </section>

        {/* CỤM 5 — Closing CTA khác biệt theo trạng thái đăng nhập */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-obs-accent/25 bg-obs-surface p-6 shadow-[0_2px_12px_rgba(8,102,255,0.06)] sm:flex-row sm:items-center sm:p-7">
          <div>
            <h3 className="text-base font-bold text-obs-primary sm:text-lg">
              {isAuthenticated
                ? "Tiếp tục theo dõi trực tiếp các khu vực"
                : "Sẵn sàng theo dõi tình hình ngập lụt quanh bạn?"}
            </h3>
            <p className="mt-1 text-xs text-obs-secondary sm:text-sm">
              {isAuthenticated
                ? "Mở bản đồ cảnh báo lũ lụt để kiểm tra vị trí của bạn hoặc xem biểu đồ diễn biến mới nhất."
                : "Đăng nhập tài khoản để mở bản đồ trực tuyến, theo dõi chi tiết từng điểm đo và nhận cảnh báo sớm."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={onOpenMap}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent transition-opacity duration-200 hover:opacity-90 sm:text-sm"
                >
                  <span>Mở Bản đồ</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onOpenStationDetail}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-obs-md border border-obs-border bg-obs-bg px-4 text-xs font-semibold text-obs-primary transition-colors duration-200 hover:bg-obs-elevated sm:text-sm"
                >
                  <span>Chi tiết trạm</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-obs-md bg-obs-accent px-5 text-xs font-semibold text-obs-on-accent transition-opacity duration-200 hover:opacity-90 sm:text-sm"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập ngay</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="mt-6 border-t border-obs-border bg-obs-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-obs-sm bg-obs-accent text-obs-on-accent">
                <Waves className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-bold text-obs-primary">
                Theo dõi mực nước
              </span>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-obs-secondary">
              Hệ thống theo dõi mưa, mực nước và cảnh báo ngập lụt sớm, giúp cộng
              đồng chủ động nắm bắt tình hình và ứng phó an toàn khi thời tiết xấu.
            </p>
          </div>

          <nav aria-label="Liên kết nhanh" className="md:col-span-3">
            <h4 className="obs-label">Điều hướng</h4>
            <ul className="mt-3 space-y-2.5 text-sm">
              {isAuthenticated ? (
                <>
                  <li>
                    <button
                      type="button"
                      onClick={onOpenMap}
                      className="cursor-pointer text-obs-primary transition-colors hover:text-obs-accent hover:underline"
                    >
                      Bản đồ cảnh báo lũ lụt
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={onOpenStationDetail}
                      className="cursor-pointer text-obs-primary transition-colors hover:text-obs-accent hover:underline"
                    >
                      Chi tiết trạm
                    </button>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection("welcome-features")}
                      className="cursor-pointer text-obs-primary transition-colors hover:text-obs-accent hover:underline"
                    >
                      Tính năng nổi bật
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection("welcome-pipeline")}
                      className="cursor-pointer text-obs-primary transition-colors hover:text-obs-accent hover:underline"
                    >
                      Cách hoạt động
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="cursor-pointer font-semibold text-obs-accent transition-opacity hover:underline"
                    >
                      Đăng nhập hệ thống
                    </button>
                  </li>
                </>
              )}
            </ul>
          </nav>

          <div className="md:col-span-4">
            <h4 className="obs-label">Điểm nổi bật</h4>
            <ul className="mt-3 space-y-2 text-sm text-obs-primary">
              <li>Theo dõi mưa &amp; mực nước liên tục</li>
              <li>Cảnh báo sớm khi mực nước dâng cao</li>
              <li>Bản đồ trực quan theo từng khu vực</li>
              <li>Thông báo nhanh qua Telegram &amp; Email</li>
            </ul>
          </div>
        </div>

        <div className="border-t border-obs-border">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-xs text-obs-secondary sm:px-6">
            <span>© 2026 Theo dõi mực nước · Hệ thống cảnh báo ngập lụt sớm</span>
            <span>Thông tin cập nhật liên tục tại các điểm theo dõi</span>
          </div>
        </div>
      </footer>
    </>
  );
}
