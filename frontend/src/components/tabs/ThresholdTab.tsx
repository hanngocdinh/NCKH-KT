import { useEffect, useState } from "react";
import { BellRing, Check, Save, ShieldCheck } from "lucide-react";
import { useSendTestNotification, useUpdateStationConfig } from "../../api/hooks";
import type {
  StationConfig,
  StationConfigUpdate,
  StoredAuth,
} from "../../api/types";
import { validateStationConfig } from "../../lib/validity";

interface ThresholdTabProps {
  deviceId: string;
  config: StationConfig | null | undefined;
  auth: StoredAuth | null;
}

const DEFAULTS: StationConfigUpdate = {
  overflow_level_cm: 40,
  warning_margin_cm: 10,
  hysteresis_cm: 2,
  recovery_hold_seconds: 120,
};

export function ThresholdTab({ deviceId, config, auth }: ThresholdTabProps) {
  const [form, setForm] = useState<StationConfigUpdate>(DEFAULTS);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const updateMutation = useUpdateStationConfig(deviceId, auth);
  const testNotifMutation = useSendTestNotification(deviceId, auth);

  useEffect(() => {
    if (config) {
      setForm({
        overflow_level_cm: config.overflow_level_cm,
        warning_margin_cm: config.warning_margin_cm,
        hysteresis_cm: config.hysteresis_cm,
        recovery_hold_seconds: config.recovery_hold_seconds,
      });
    } else {
      setForm(DEFAULTS);
    }
    setFeedback(null);
  }, [config, deviceId]);

  const validationError = validateStationConfig(form);
  const previewWarning = Math.max(
    0,
    form.overflow_level_cm - form.warning_margin_cm,
  );
  const maxPreview = Math.max(form.overflow_level_cm * 1.25, 50);

  const handleConfirmSave = async () => {
    setConfirmOpen(false);
    setFeedback(null);
    try {
      await updateMutation.mutateAsync(form);
      setFeedback({ type: "ok", text: "Đã lưu cấu hình ngưỡng trạm thành công." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể lưu cấu hình.",
      });
    }
  };

  const handleTestNotification = async () => {
    setFeedback(null);
    try {
      const res = await testNotifMutation.mutateAsync();
      setFeedback({
        type: "ok",
        text: res.queued
          ? `Đã xếp hàng thông báo thử nghiệm (#${res.alert_id ?? "?"}).`
          : "Thông báo thử nghiệm đã được gửi yêu cầu.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể gửi thông báo thử nghiệm.",
      });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        {!config && (
          <div className="rounded-obs-md border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
            Thiết bị <strong>{deviceId}</strong> chưa có cấu hình trên DB. Nhập
            thông số bên dưới và lưu để kích hoạt cảnh báo.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="obs-label block">Mức tràn (cm)</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={form.overflow_level_cm}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  overflow_level_cm: Number(e.target.value),
                }))
              }
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="obs-label block">Vùng đệm cảnh báo (cm)</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={form.warning_margin_cm}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  warning_margin_cm: Number(e.target.value),
                }))
              }
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="obs-label block">Hysteresis chống nhiễu (cm)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              value={form.hysteresis_cm}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  hysteresis_cm: Number(e.target.value),
                }))
              }
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="obs-label block">Giữ ổn định hạ mức (giây)</span>
            <input
              type="number"
              step="10"
              min="0"
              value={form.recovery_hold_seconds}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  recovery_hold_seconds: Math.round(Number(e.target.value)),
                }))
              }
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary focus:border-obs-accent"
            />
          </label>
        </div>

        {validationError && (
          <p className="rounded-obs-md border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            {validationError}
          </p>
        )}

        {feedback && (
          <p
            className={`rounded-obs-md border px-3 py-2 text-xs ${
              feedback.type === "ok"
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-400"
                : "border-red-400/30 bg-red-500/10 text-red-400"
            }`}
          >
            {feedback.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={Boolean(validationError) || updateMutation.isPending}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 rounded-obs-md bg-obs-accent px-5 py-3 text-xs font-semibold text-obs-on-accent transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {updateMutation.isPending ? "Đang lưu..." : "Lưu cấu hình"}
          </button>

          <button
            type="button"
            disabled={testNotifMutation.isPending}
            onClick={handleTestNotification}
            className="inline-flex items-center gap-2 rounded-obs-md border border-obs-border bg-obs-elevated px-4 py-3 text-xs font-medium text-obs-primary transition-colors hover:border-obs-accent disabled:opacity-50"
          >
            <BellRing className="h-4 w-4" aria-hidden="true" />
            {testNotifMutation.isPending ? "Đang gửi..." : "Gửi cảnh báo thử nghiệm"}
          </button>
        </div>
      </div>

      {/* Live Preview Panel */}
      <div className="rounded-obs-lg border border-obs-border bg-obs-bg p-5 lg:col-span-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-obs-accent" aria-hidden="true" />
          <span className="obs-label">Xem trước vùng ngưỡng</span>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex h-5 w-full overflow-hidden rounded-full bg-obs-elevated">
            <div
              className="bg-emerald-400 transition-all"
              style={{
                width: `${Math.min(100, (previewWarning / maxPreview) * 100)}%`,
              }}
              title="An toàn"
            />
            <div
              className="bg-amber-400 transition-all"
              style={{
                width: `${Math.min(
                  100,
                  ((form.overflow_level_cm - previewWarning) / maxPreview) * 100,
                )}%`,
              }}
              title="Cảnh báo"
            />
            <div className="flex-1 bg-red-400" title="Nguy hiểm (tràn)" />
          </div>

          <dl className="space-y-2 text-xs">
            <div className="flex justify-between rounded-obs-sm border border-obs-border bg-obs-surface px-3 py-2">
              <dt className="text-obs-secondary">Vùng an toàn</dt>
              <dd className="font-mono font-semibold tabular-nums text-emerald-400">
                &lt; {previewWarning.toFixed(1)} cm
              </dd>
            </div>
            <div className="flex justify-between rounded-obs-sm border border-obs-border bg-obs-surface px-3 py-2">
              <dt className="text-obs-secondary">Ngưỡng cảnh báo</dt>
              <dd className="font-mono font-semibold tabular-nums text-amber-400">
                {previewWarning.toFixed(1)} – {form.overflow_level_cm.toFixed(1)} cm
              </dd>
            </div>
            <div className="flex justify-between rounded-obs-sm border border-obs-border bg-obs-surface px-3 py-2">
              <dt className="text-obs-secondary">Ngưỡng tràn</dt>
              <dd className="font-mono font-semibold tabular-nums text-red-400">
                ≥ {form.overflow_level_cm.toFixed(1)} cm
              </dd>
            </div>
            <div className="flex justify-between rounded-obs-sm border border-obs-border bg-obs-surface px-3 py-2">
              <dt className="text-obs-secondary">Hạ cảnh báo khi dưới</dt>
              <dd className="font-mono font-semibold tabular-nums text-obs-primary">
                {Math.max(0, previewWarning - form.hysteresis_cm).toFixed(1)} cm (
                {form.recovery_hold_seconds}s)
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Confirmation Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-obs-lg border border-obs-border bg-obs-surface p-6 shadow-2xl">
            <h4 className="text-sm font-bold text-obs-primary">
              Xác nhận cập nhật cấu hình trạm
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-obs-secondary">
              Áp dụng ngưỡng mới cho trạm{" "}
              <strong className="font-mono text-obs-primary">{deviceId}</strong>: Cảnh
              báo <strong className="text-obs-primary">{previewWarning.toFixed(1)} cm</strong>,
              Mức tràn{" "}
              <strong className="text-obs-primary">
                {form.overflow_level_cm.toFixed(1)} cm
              </strong>
              .
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-obs-md border border-obs-border bg-obs-elevated px-4 py-2 text-xs font-medium text-obs-primary"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 rounded-obs-md bg-obs-accent px-4 py-2 text-xs font-semibold text-obs-on-accent"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Xác nhận lưu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
