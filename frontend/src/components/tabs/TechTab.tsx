import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { HealthResponse, SnapshotResponse } from "../../api/types";
import { formatHorizon } from "../../lib/forecast";

interface TechTabProps {
  health: HealthResponse | undefined;
  snapshot: SnapshotResponse | undefined;
  forecastIssues: string[];
}

export function TechTab({ health, snapshot, forecastIssues }: TechTabProps) {
  const [copied, setCopied] = useState(false);

  const payload = {
    forecast_validation_issues: forecastIssues,
    health: health ?? null,
    snapshot: snapshot ?? null,
  };

  const jsonText = JSON.stringify(payload, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  };

  return (
    <div className="space-y-4">
      {health && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Phiên bản mô hình</div>
            <div className="mt-1.5 truncate font-mono text-xs font-semibold text-obs-primary">
              {health.model_version ?? "Chưa nạp"}
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Khung dự báo</div>
            <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
              {health.forecast_horizons_seconds.map(formatHorizon).join(", ")}
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Client SSE / WS</div>
            <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
              {health.active_subscribers} đang kết nối
            </div>
          </div>
          <div className="rounded-obs-md border border-obs-border bg-obs-bg p-4">
            <div className="obs-label">Số bản ghi DB</div>
            <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
              {health.database?.telemetry ?? 0} mẫu ·{" "}
              {health.database?.alert_events ?? 0} cảnh báo
            </div>
          </div>
        </div>
      )}

      <div className="rounded-obs-md border border-obs-border bg-obs-bg p-3.5 text-xs text-obs-secondary">
        <strong className="text-obs-primary">Chất lượng dữ liệu:</strong>{" "}
        <code className="rounded-obs-sm bg-obs-elevated px-1.5 py-0.5 text-obs-primary">
          valid
        </code>{" "}
        mẫu mới hợp lệ ·{" "}
        <code className="rounded-obs-sm bg-obs-elevated px-1.5 py-0.5 text-obs-primary">
          stale
        </code>{" "}
        đến muộn (lưu lịch sử) ·{" "}
        <code className="rounded-obs-sm bg-obs-elevated px-1.5 py-0.5 text-obs-primary">
          invalid
        </code>{" "}
        lỗi thời gian hoặc cảm biến.
      </div>

      <div className="overflow-hidden rounded-obs-md border border-obs-border">
        <div className="flex items-center justify-between border-b border-obs-border bg-obs-bg px-4 py-2.5">
          <span className="obs-label">Snapshot &amp; Diagnostics JSON</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-obs-sm border border-obs-border bg-obs-elevated px-2.5 py-1 font-mono text-[11px] font-medium text-obs-primary transition-colors hover:border-obs-accent hover:text-obs-accent"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "ĐÃ CHÉP" : "SAO CHÉP"}
          </button>
        </div>
        <pre className="max-h-96 overflow-auto bg-[#13111C] p-4 font-mono text-xs leading-relaxed text-[#E9E6F2]">
          {jsonText}
        </pre>
      </div>
    </div>
  );
}
