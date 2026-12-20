import { useState } from "react";
import { Download, Play, Square } from "lucide-react";
import { downloadExperimentsCsv } from "../../api/client";
import { useStartExperiment, useStopExperiment } from "../../api/hooks";
import type { StoredAuth } from "../../api/types";
import { SelectField } from "../ui/SelectField";

type ExperimentScenario = "normal" | "warning" | "danger" | "recovery";

const SCENARIO_OPTIONS: ReadonlyArray<{ value: ExperimentScenario; label: string }> = [
  { value: "normal", label: "Bình thường (normal)" },
  { value: "warning", label: "Cảnh báo (warning)" },
  { value: "danger", label: "Nguy hiểm (danger)" },
  { value: "recovery", label: "Hạ mức (recovery)" },
];

interface SessionSettingsPanelProps {
  deviceId: string;
  auth: StoredAuth | null;
}

export function SessionSettingsPanel({
  deviceId,
  auth,
}: SessionSettingsPanelProps) {
  const [experimentId, setExperimentId] = useState("dot-do-01");
  const [scenario, setScenario] = useState<ExperimentScenario>("normal");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const startMutation = useStartExperiment(auth);
  const stopMutation = useStopExperiment(auth);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await startMutation.mutateAsync({
        device_id: deviceId,
        experiment_id: experimentId.trim(),
        scenario,
      });
      setFeedback({
        type: "ok",
        text: `Đang ghi nhận phiên "${res.experiment_id}" (${res.scenario}) cho trạm ${res.device_id}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể bắt đầu phiên đo.",
      });
    }
  };

  const handleStop = async () => {
    setFeedback(null);
    try {
      await stopMutation.mutateAsync(deviceId);
      setFeedback({
        type: "ok",
        text: `Đã dừng gắn nhãn phiên đo cho trạm ${deviceId}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể dừng phiên đo.",
      });
    }
  };

  const handleExport = async () => {
    setFeedback(null);
    try {
      await downloadExperimentsCsv(deviceId, auth);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể xuất CSV.",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-obs-border pb-3">
        <h3 className="text-sm font-bold text-obs-primary">
          Phiên đo đạc &amp; Xuất dữ liệu CSV
        </h3>
        <p className="mt-0.5 text-xs text-obs-secondary">
          Gắn mã phiên và kịch bản vào dữ liệu gửi về của trạm{" "}
          <span className="font-mono font-semibold text-obs-primary">{deviceId}</span>
        </p>
      </div>

      <form onSubmit={handleStart} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="obs-label block">Mã phiên đo (experiment_id)</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={80}
              pattern="[A-Za-z0-9_-]+"
              value={experimentId}
              onChange={(e) => setExperimentId(e.target.value)}
              placeholder="vd: dot-do-01"
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-sm text-obs-primary"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="obs-label block">Nhãn trạng thái kịch bản</span>
            <SelectField
              ariaLabel="Nhãn trạng thái kịch bản"
              value={scenario}
              onChange={(val) => setScenario(val as ExperimentScenario)}
              options={SCENARIO_OPTIONS}
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-sm text-obs-primary"
            />
          </div>
        </div>

        {feedback && (
          <p
            className={`rounded-obs-md border px-3 py-2 text-xs ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={startMutation.isPending}
            className="inline-flex items-center gap-2 rounded-obs-md bg-obs-accent px-5 py-3 text-xs font-semibold text-obs-on-accent hover:opacity-90 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Bắt đầu gắn nhãn phiên
          </button>
          <button
            type="button"
            disabled={stopMutation.isPending}
            onClick={handleStop}
            className="inline-flex items-center gap-2 rounded-obs-md border border-obs-border bg-obs-elevated px-4 py-3 text-xs font-medium text-obs-primary hover:border-obs-accent disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            Dừng gắn nhãn
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-obs-md border border-obs-border bg-obs-elevated px-4 py-3 text-xs font-medium text-obs-primary hover:border-obs-accent"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Tải CSV trạm này
          </button>
        </div>
      </form>
    </div>
  );
}
