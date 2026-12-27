import { useState } from "react";
import { Download, Play, Square } from "lucide-react";
import { downloadExperimentsCsv } from "../../api/client";
import { useStartExperiment, useStopExperiment } from "../../api/hooks";
import type { StoredAuth } from "../../api/types";
import { formatStationDisplayName } from "../../lib/format";
import { SelectField } from "../ui/SelectField";

type ExperimentScenario = "normal" | "warning" | "danger" | "recovery";

const SCENARIO_OPTIONS: ReadonlyArray<{ value: ExperimentScenario; label: string }> = [
  { value: "normal", label: "Bình thường" },
  { value: "warning", label: "Cảnh báo" },
  { value: "danger", label: "Nguy hiểm" },
  { value: "recovery", label: "Hạ mức" },
];

interface SessionSettingsPanelProps {
  deviceId: string;
  stationName?: string;
  auth: StoredAuth | null;
}

export function SessionSettingsPanel({
  deviceId,
  stationName,
  auth,
}: SessionSettingsPanelProps) {
  const friendlyName = formatStationDisplayName(deviceId, stationName);
  const [experimentId, setExperimentId] = useState("DotDo01");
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
      const scenarioLabel =
        SCENARIO_OPTIONS.find((opt) => opt.value === res.scenario)?.label ??
        res.scenario;
      setFeedback({
        type: "ok",
        text: `Đang ghi nhận đợt đo "${res.experiment_id}" (${scenarioLabel}) cho ${friendlyName}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể bắt đầu đợt đo.",
      });
    }
  };

  const handleStop = async () => {
    setFeedback(null);
    try {
      await stopMutation.mutateAsync(deviceId);
      setFeedback({
        type: "ok",
        text: `Đã dừng ghi nhận đợt đo cho ${friendlyName}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể dừng đợt đo.",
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
        text: err instanceof Error ? err.message : "Không thể tải bảng dữ liệu.",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-obs-border pb-3">
        <h3 className="text-sm font-bold text-obs-primary">
          Ghi nhận đợt đo &amp; Tải dữ liệu
        </h3>
        <p className="mt-0.5 text-xs text-obs-secondary">
          Đánh dấu đợt theo dõi và tải bảng số liệu của{" "}
          <span className="font-semibold text-obs-primary">{friendlyName}</span>
        </p>
      </div>

      <form onSubmit={handleStart} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="obs-label block">Tên đợt đo</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={80}
              pattern="[A-Za-z0-9_-]+"
              value={experimentId}
              onChange={(e) => setExperimentId(e.target.value)}
              placeholder="vd: DotDo01"
              className="h-10 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-sm text-obs-primary"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="obs-label block">Tình huống theo dõi</span>
            <SelectField
              ariaLabel="Tình huống theo dõi"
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
            Bắt đầu ghi nhận
          </button>
          <button
            type="button"
            disabled={stopMutation.isPending}
            onClick={handleStop}
            className="inline-flex items-center gap-2 rounded-obs-md border border-obs-border bg-obs-elevated px-4 py-3 text-xs font-medium text-obs-primary hover:border-obs-accent disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            Dừng ghi nhận
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-obs-md border border-obs-border bg-obs-elevated px-4 py-3 text-xs font-medium text-obs-primary hover:border-obs-accent"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Tải bảng dữ liệu
          </button>
        </div>
      </form>
    </div>
  );
}
