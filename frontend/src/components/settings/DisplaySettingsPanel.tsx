import { RotateCcw, Volume2 } from "lucide-react";
import {
  DEFAULT_PREFERENCES,
  playAlertTone,
  type ChartRangeKey,
  type UserPreferences,
} from "../../lib/preferences";

interface DisplaySettingsPanelProps {
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
}

const HISTORY_OPTIONS = [100, 240, 500, 1000] as const;
const POLL_OPTIONS = [3, 5, 10, 30] as const;
const THEME_OPTIONS = [
  { key: "dark", label: "Obsidian (Tối)", desc: "#13111C · Tím phosphor" },
  { key: "light", label: "Nền sáng", desc: "Tương phản cao ban ngày" },
] as const;

export function DisplaySettingsPanel({
  preferences,
  onUpdatePreferences,
}: DisplaySettingsPanelProps) {
  return (
    <div className="space-y-5">
      <div className="border-b border-obs-border pb-3">
        <h3 className="text-sm font-bold text-obs-primary">
          Giao diện &amp; Tùy chọn hiển thị
        </h3>
        <p className="mt-0.5 text-xs text-obs-secondary">
          Cấu hình được lưu tự động trên trình duyệt này
        </p>
      </div>

      <div>
        <span className="obs-label mb-2 block">Chủ đề giao diện</span>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => onUpdatePreferences({ ...preferences, theme: opt.key })}
              className={`rounded-obs-md border p-3.5 text-left transition-colors ${
                preferences.theme === opt.key
                  ? "border-obs-accent bg-obs-accent-subtle text-obs-primary"
                  : "border-obs-border bg-obs-bg text-obs-secondary hover:text-obs-primary"
              }`}
            >
              <div className="text-xs font-bold text-obs-primary">{opt.label}</div>
              <div className="mt-0.5 font-mono text-[11px] text-obs-secondary">
                {opt.desc}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="obs-label block">Số bản ghi lịch sử</span>
          <select
            value={preferences.historyLimit}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                historyLimit: Number(e.target.value),
              })
            }
            className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary"
          >
            {HISTORY_OPTIONS.map((count) => (
              <option key={count} value={count}>
                {count} mẫu gần nhất
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="obs-label block">Khung thời gian mặc định</span>
          <select
            value={preferences.defaultChartRange}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                defaultChartRange: e.target.value as ChartRangeKey,
              })
            }
            className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-sm text-obs-primary"
          >
            <option value="5m">5 phút gần nhất</option>
            <option value="15m">15 phút gần nhất</option>
            <option value="1h">1 giờ gần nhất</option>
            <option value="all">Toàn bộ lịch sử đã tải</option>
          </select>
        </label>
      </div>

      <div className="space-y-3 rounded-obs-lg border border-obs-border bg-obs-bg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-obs-primary">
              Tự động kiểm tra trạng thái kết nối thiết bị
            </div>
            <div className="text-[11px] text-obs-secondary">
              Đồng bộ dự phòng khi thiết bị ngưng gửi mẫu qua WebSocket
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              disabled={!preferences.autoSync}
              aria-label="Chu kỳ kiểm tra dự phòng"
              value={preferences.fallbackPollSeconds}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  fallbackPollSeconds: Number(e.target.value),
                })
              }
              className="h-9 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 font-mono text-xs text-obs-primary disabled:opacity-40"
            >
              {POLL_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec} giây
                </option>
              ))}
            </select>
            <input
              type="checkbox"
              aria-label="Bật tự động kiểm tra dự phòng"
              checked={preferences.autoSync}
              onChange={(e) =>
                onUpdatePreferences({ ...preferences, autoSync: e.target.checked })
              }
              className="h-4 w-4 accent-[#A78BFA]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-obs-border pt-3">
          <div>
            <div className="text-xs font-semibold text-obs-primary">
              Âm thanh cảnh báo khi mực nước tăng cấp
            </div>
            <div className="text-[11px] text-obs-secondary">
              Phát tín hiệu âm thanh khi chuyển lên Cảnh báo / Nguy hiểm
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => playAlertTone(2)}
              className="inline-flex h-8 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 font-mono text-[11px] font-medium text-obs-primary hover:border-obs-accent"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              NGHE THỬ
            </button>
            <input
              type="checkbox"
              aria-label="Bật âm thanh cảnh báo"
              checked={preferences.soundAlert}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  soundAlert: e.target.checked,
                })
              }
              className="h-4 w-4 accent-[#A78BFA]"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onUpdatePreferences(DEFAULT_PREFERENCES)}
          className="inline-flex h-9 items-center gap-1.5 rounded-obs-md border border-obs-border bg-obs-elevated px-3.5 text-xs font-medium text-obs-primary hover:border-obs-accent"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Khôi phục mặc định
        </button>
      </div>
    </div>
  );
}
