import { RotateCcw, Volume2 } from "lucide-react";
import {
  DEFAULT_PREFERENCES,
  playAlertTone,
  type ChartRangeKey,
  type UserPreferences,
} from "../../lib/preferences";
import { SelectField } from "../ui/SelectField";

interface DisplaySettingsPanelProps {
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
}

const HISTORY_OPTIONS = [100, 240, 500, 1000] as const;
const POLL_OPTIONS = [3, 5, 10, 30] as const;

const CHART_RANGE_OPTIONS: ReadonlyArray<{ value: ChartRangeKey; label: string }> = [
  { value: "5m", label: "5 phút gần nhất" },
  { value: "15m", label: "15 phút gần nhất" },
  { value: "1h", label: "1 giờ gần nhất" },
  { value: "all", label: "Toàn bộ lịch sử đã tải" },
];

export function DisplaySettingsPanel({
  preferences,
  onUpdatePreferences,
}: DisplaySettingsPanelProps) {
  return (
    <div className="space-y-5">
      <div className="border-b border-obs-border pb-3">
        <h3 className="text-sm font-bold text-obs-primary">
          Tùy chọn hiển thị &amp; Đồng bộ
        </h3>
        <p className="mt-0.5 text-xs text-obs-secondary">
          Cấu hình được lưu tự động trên trình duyệt này
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span className="obs-label block">Số bản ghi lịch sử</span>
          <SelectField
            ariaLabel="Số bản ghi lịch sử"
            value={String(preferences.historyLimit)}
            onChange={(val) =>
              onUpdatePreferences({
                ...preferences,
                historyLimit: Number(val),
              })
            }
            options={HISTORY_OPTIONS.map((count) => ({
              value: String(count),
              label: `${count} mẫu gần nhất`,
            }))}
            className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="obs-label block">Khung thời gian mặc định</span>
          <SelectField
            ariaLabel="Khung thời gian mặc định"
            value={preferences.defaultChartRange}
            onChange={(val) =>
              onUpdatePreferences({
                ...preferences,
                defaultChartRange: val as ChartRangeKey,
              })
            }
            options={CHART_RANGE_OPTIONS}
            className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-sm text-obs-primary"
          />
        </div>
      </div>

      <div className="space-y-3 rounded-obs-lg border border-obs-border bg-obs-bg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-obs-primary">
              Tự động kiểm tra trạng thái kết nối thiết bị
            </div>
            <div className="text-[11px] text-obs-secondary">
              Tự động cập nhật dự phòng khi kết nối trực tiếp tạm gián đoạn
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SelectField
              disabled={!preferences.autoSync}
              ariaLabel="Chu kỳ kiểm tra dự phòng"
              value={String(preferences.fallbackPollSeconds)}
              onChange={(val) =>
                onUpdatePreferences({
                  ...preferences,
                  fallbackPollSeconds: Number(val),
                })
              }
              menuAlign="right"
              options={POLL_OPTIONS.map((sec) => ({
                value: String(sec),
                label: `${sec} giây`,
              }))}
              className="h-8 min-w-[88px] rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 font-mono text-xs text-obs-primary"
            />
            <input
              type="checkbox"
              aria-label="Bật tự động kiểm tra dự phòng"
              checked={preferences.autoSync}
              onChange={(e) =>
                onUpdatePreferences({ ...preferences, autoSync: e.target.checked })
              }
              className="h-4 w-4 accent-[#0866FF]"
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
              Nghe thử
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
              className="h-4 w-4 accent-[#0866FF]"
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
