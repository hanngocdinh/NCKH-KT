import { Fragment, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Cpu,
  Database,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Waves,
} from "lucide-react";
import type { MapStationItem, TelemetryItem } from "../../api/types";
import type { ValidatedForecast } from "../../lib/forecast";
import { getOperatorStatus, type OperatorStatus } from "../../lib/operatorStatus";
import { MiniStationMap, type MiniMapPin } from "../map/MiniStationMap";

interface WelcomeViewProps {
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
  onOpenMap: () => void;
  onOpenStationDetail: () => void;
}

type PreviewTab = "chart" | "alerts";

const PIPELINE = [
  { Icon: Radio, label: "Cảm biến tại trạm", note: "Đo mưa & mực nước mỗi 5s" },
  { Icon: Database, label: "Máy chủ xử lý", note: "Kiểm định & lưu trữ dữ liệu" },
  { Icon: Cpu, label: "Phân tích AI", note: "Dự báo +15 / +30 / +60 giây" },
  { Icon: ShieldCheck, label: "Cảnh báo sớm", note: "Bản đồ trực tuyến & Telegram" },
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

export function WelcomeView({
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
  onOpenMap,
  onOpenStationDetail,
}: WelcomeViewProps) {
  const [tab, setTab] = useState<PreviewTab>("chart");

  const stationName = stationDisplayName || deviceId;
  const liveWater = measurement?.water_level_cm ?? null;
  const liveRain = latest && latest.rain_valid ? latest.rain_rate_mmh : null;
  const f60 = forecasts[60]?.level_cm ?? null;

  const pins = useMemo<MiniMapPin[]>(() => {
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
        name: st.display_name?.trim() || st.device_id,
        lat: st.latitude,
        lng: st.longitude,
        state: getOperatorStatus(evaluated).state,
      });
    }
    return result;
  }, [stations, liveMaxAgeSeconds]);

  const statusDot =
    operatorStatus.state === "danger"
      ? "bg-red-500"
      : operatorStatus.state === "warning"
        ? "bg-amber-500"
        : operatorStatus.state === "normal"
          ? "bg-emerald-500"
          : "bg-slate-400";

  return (
    <>
      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* CỤM 1 — SaaS Hero: Value Prop + Elevated Dashboard Preview */}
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
            {/* Left: Crisp SaaS Pitch */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-obs-border bg-obs-surface px-3 py-1 text-xs font-medium text-obs-primary shadow-2xs">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  {operatorStatus.state === "normal" && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                  )}
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${statusDot}`} />
                </span>
                <span>{operatorStatus.label}</span>
                <span className="text-obs-secondary">·</span>
                <span className="font-mono text-[11px] text-obs-secondary">
                  {stationName}
                </span>
              </div>

              <h2
                id="welcome-hero"
                className="text-balance text-3xl font-bold leading-[1.14] tracking-tight text-obs-primary sm:text-[2.25rem]"
              >
                Quan trắc mực nước &amp;{" "}
                <span className="text-obs-accent">cảnh báo ngập sớm.</span>
              </h2>

              <p className="max-w-md text-sm leading-relaxed text-obs-secondary sm:text-[0.96rem]">
                Nền tảng AI–IoT giám sát trạm đo theo thời gian thực, dự báo mực
                nước ngắn hạn và gửi cảnh báo tự động tới người dân.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenMap}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-obs-md bg-obs-accent px-5 text-sm font-semibold text-obs-on-accent shadow-[0_4px_14px_rgba(8,102,255,0.28)] transition-opacity duration-200 hover:opacity-90"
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
              </div>

              {/* Compact SaaS Key Metrics Strip */}
              <dl className="mt-2 grid grid-cols-3 gap-4 border-t border-obs-border pt-5">
                <div>
                  <dt className="text-[11px] font-medium text-obs-secondary">Chu kỳ đo</dt>
                  <dd className="font-display mt-0.5 text-lg text-obs-primary">5 giây</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-obs-secondary">Dự báo AI</dt>
                  <dd className="font-display mt-0.5 text-lg text-obs-primary">15–60s</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-obs-secondary">Cập nhật</dt>
                  <dd className="font-display mt-0.5 text-lg text-obs-primary">Trực tiếp</dd>
                </div>
              </dl>
            </div>

            {/* Right: Elevated SaaS Dashboard Window Preview */}
            <div className="overflow-hidden rounded-2xl border border-obs-border bg-obs-surface shadow-[0_12px_36px_rgba(28,43,51,0.08)] lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obs-border bg-obs-bg/80 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-obs-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-obs-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-obs-border" />
                  </span>
                  <span className="ml-1 rounded bg-obs-surface px-2 py-0.5 text-[11px] font-medium text-obs-secondary">
                    {stationName}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Xem trước dashboard"
                  className="inline-flex rounded-obs-sm border border-obs-border bg-obs-surface p-0.5 text-[11px]"
                >
                  {(
                    [
                      { key: "chart", label: "Biểu đồ & AI" },
                      { key: "alerts", label: "Ngưỡng động" },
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
                      {liveWater !== null ? "Trực tiếp" : "Minh hoạ"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-obs-border bg-obs-bg/70 p-3">
                    <div className="text-[11px] font-semibold text-obs-secondary">
                      Lượng mưa
                    </div>
                    <div className="font-display mt-1 text-xl text-obs-primary">
                      {liveRain !== null ? `${liveRain.toFixed(1)} mm/h` : "12.0 mm/h"}
                    </div>
                    <div className="mt-0.5 text-[10px] text-obs-secondary">
                      Chu kỳ 5s
                    </div>
                  </div>
                  <div className="rounded-xl border border-obs-accent/25 bg-obs-accent-subtle p-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-obs-accent">
                      <span>Dự báo +60s</span>
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                    </div>
                    <div className="font-display mt-1 text-xl text-obs-primary">
                      {f60 !== null ? `${f60.toFixed(1)} cm` : "22.6 cm"}
                    </div>
                    <div className="mt-0.5 text-[10px] text-obs-secondary">
                      Phân tích AI
                    </div>
                  </div>
                </div>

                {tab === "chart" ? (
                  <div className="rounded-xl border border-obs-border bg-obs-surface p-3.5">
                    <div className="mb-2 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-obs-primary">
                        Diễn biến mực nước &amp; xu hướng dự báo
                      </span>
                      <div className="flex items-center gap-3 font-mono text-[10px] text-obs-secondary">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-0.5 w-3 bg-obs-accent" /> Thực đo
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-0.5 w-3 border-t-2 border-dashed border-obs-primary" /> Dự báo
                        </span>
                      </div>
                    </div>
                    <svg
                      viewBox="0 0 460 130"
                      className="h-32 w-full"
                      role="img"
                      aria-label="Minh hoạ biểu đồ mực nước và dự báo AI"
                    >
                      <line x1="0" y1="20" x2="460" y2="20" stroke="#DC2626" strokeWidth="1" strokeDasharray="4 4" opacity="0.55" />
                      <text x="6" y="15" fontSize="9" fill="#B91C1C" fontFamily="monospace">
                        Tràn {overflowLevelCm}cm
                      </text>
                      <line x1="0" y1="50" x2="460" y2="50" stroke="#D97706" strokeWidth="1" strokeDasharray="4 4" opacity="0.65" />
                      <text x="6" y="45" fontSize="9" fill="#B45309" fontFamily="monospace">
                        Cảnh báo {warningLevelCm}cm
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
                        Thước ngưỡng động theo trạm
                      </span>
                      <span className="font-mono text-[11px] text-obs-secondary">
                        CB {warningLevelCm} · Tràn {overflowLevelCm} cm
                      </span>
                    </div>
                    <div className="relative mt-3 h-2.5 w-full rounded-full bg-obs-elevated">
                      <div
                        className="h-full rounded-full bg-obs-accent"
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
                      Tự động lọc nhiễu chống báo động giả · Gửi cảnh báo tức thì lên bản đồ &amp; Telegram.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <div role="separator" className="h-px bg-obs-border/70" />

        {/* CỤM 2 — Bản đồ cảnh báo lũ lụt */}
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
                <div className="font-mono text-[10px] font-bold tracking-wider text-obs-accent uppercase">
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
              <span>Mở bản đồ &amp; định vị GPS</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative mt-4 h-80 sm:h-96">
            <MiniStationMap pins={pins} onOpenFullMap={onOpenMap} />
          </div>
        </section>

        <div role="separator" className="h-px bg-obs-border/70" />

        {/* CỤM 3 — SaaS Bento Grid Tính năng chính */}
        <section aria-labelledby="welcome-features" className="space-y-4">
          <div className="px-1">
            <div className="font-mono text-[10px] font-bold tracking-wider text-obs-accent uppercase">
              Nền tảng vận hành
            </div>
            <h3
              id="welcome-features"
              className="mt-0.5 text-lg font-semibold text-obs-primary sm:text-xl"
            >
              Tính năng chính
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
                  Thu thập dữ liệu liên tục mỗi 5 giây
                </h4>
                <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-obs-secondary">
                  Thiết bị tại trạm đo liên tục mực nước và lượng mưa theo chu
                  kỳ ngắn, tự lưu tạm và đồng bộ bù ngay khi kết nối mạng ổn định trở lại.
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
                  Dự báo AI ngắn hạn
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-obs-secondary">
                  Kết hợp tổng mưa tích luỹ và tốc độ nước dâng để dự báo xu
                  hướng mực nước trước khi chạm mức tràn.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center font-mono text-xs font-semibold">
                <span className="rounded-lg border border-obs-accent/20 bg-obs-accent-subtle py-1.5 text-obs-accent">+15s</span>
                <span className="rounded-lg border border-obs-accent/20 bg-obs-accent-subtle py-1.5 text-obs-accent">+30s</span>
                <span className="rounded-lg border border-obs-accent/20 bg-obs-accent-subtle py-1.5 text-obs-accent">+60s</span>
              </div>
            </div>

            {/* Bento 3 (5) */}
            <div className="flex flex-col justify-between rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_8px_rgba(28,43,51,0.03)] transition-colors duration-200 hover:border-obs-accent/40 md:col-span-5">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obs-accent-subtle text-obs-accent">
                  <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                </div>
                <h4 className="mt-4 text-base font-semibold text-obs-primary">
                  Ngưỡng động từng vị trí
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-obs-secondary">
                  Điều chỉnh mức cảnh báo và mức tràn riêng cho từng điểm đặt trạm
                  ngay trong mục Cài đặt theo địa hình thực tế.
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
                  Cảnh báo đa kênh tức thì
                </h4>
                <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-obs-secondary">
                  Cập nhật trực tiếp trên bản đồ cảnh báo lũ lụt, đồng thời gửi
                  thông báo tự động qua Telegram và Email ngay khi mực nước vượt ngưỡng.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div role="separator" className="h-px bg-obs-border/70" />

        {/* CỤM 4 — Quy trình hoạt động 4 bước có mũi tên */}
        <section
          aria-labelledby="welcome-pipeline"
          className="rounded-2xl border border-obs-border bg-obs-surface p-6 shadow-[0_2px_12px_rgba(28,43,51,0.04)] sm:p-7"
        >
          <div className="font-mono text-[10px] font-bold tracking-wider text-obs-accent uppercase">
            Kiến trúc hệ thống
          </div>
          <h3 id="welcome-pipeline" className="mt-0.5 text-lg font-semibold text-obs-primary">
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
                    <div className="font-mono text-[10px] font-bold text-obs-accent">
                      BƯỚC {index + 1}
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

        {/* CỤM 5 — Compact SaaS Closing CTA */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-obs-accent/25 bg-obs-surface p-6 shadow-[0_2px_12px_rgba(8,102,255,0.06)] sm:flex-row sm:items-center sm:p-7">
          <div>
            <h3 className="text-base font-bold text-obs-primary sm:text-lg">
              Bắt đầu theo dõi trực tiếp các trạm quan trắc
            </h3>
            <p className="mt-1 text-xs text-obs-secondary sm:text-sm">
              Xem vị trí của bạn trên bản đồ cảnh báo lũ lụt hoặc theo dõi biểu đồ thời gian thực.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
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
              Hệ thống AI–IoT giám sát mưa, mực nước và cảnh báo ngập lụt sớm.
              Đề tài nghiên cứu khoa học kỹ thuật (mô hình sa bàn thử nghiệm).
            </p>
          </div>

          <nav aria-label="Liên kết nhanh" className="md:col-span-3">
            <h4 className="obs-label">Điều hướng</h4>
            <ul className="mt-3 space-y-2.5 text-sm">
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
            </ul>
          </nav>

          <div className="md:col-span-4">
            <h4 className="obs-label">Tính năng nổi bật</h4>
            <ul className="mt-3 space-y-2 text-sm text-obs-primary">
              <li>Quan trắc mưa &amp; mực nước 24/7</li>
              <li>Dự báo mực nước ngắn hạn bằng AI</li>
              <li>Bản đồ cảnh báo &amp; định vị GPS</li>
              <li>Cảnh báo tự động qua Telegram &amp; Email</li>
            </ul>
          </div>
        </div>

        <div className="border-t border-obs-border">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-xs text-obs-secondary sm:px-6">
            <span>© 2026 NCKH-KT · Hệ thống cảnh báo lũ lụt AI–IoT</span>
            <span>Dữ liệu hiển thị tại các điểm đặt trạm đo</span>
          </div>
        </div>
      </footer>
    </>
  );
}
