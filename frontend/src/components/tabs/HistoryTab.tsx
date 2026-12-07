import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { downloadExperimentsCsv } from "../../api/client";
import type { StoredAuth, TelemetryItem } from "../../api/types";
import {
  ALERT_LABELS,
  formatHorizon,
  selectModelForecasts,
  type ValidatedForecast,
} from "../../lib/forecast";
import { formatVnDateTime } from "../../lib/format";

interface HistoryTabProps {
  deviceId: string;
  rows: TelemetryItem[];
  activeForecasts: Record<number, ValidatedForecast>;
  auth: StoredAuth | null;
}

type StatusFilter = "all" | "0" | "1" | "2";

const PAGE_SIZE = 15;

export function HistoryTab({
  deviceId,
  rows,
  activeForecasts,
  auth,
}: HistoryTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const horizons = useMemo(
    () =>
      Object.keys(activeForecasts)
        .map(Number)
        .sort((a, b) => a - b),
    [activeForecasts],
  );

  const filtered = useMemo(() => {
    const sorted = [...rows].sort(
      (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
    );
    if (statusFilter === "all") return sorted;
    const targetLevel = Number(statusFilter);
    return sorted.filter((row) => row.alert_level === targetLevel);
  }, [rows, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadExperimentsCsv(deviceId, auth);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Xuất CSV thất bại");
    } finally {
      setExporting(false);
    }
  };

  const alertBadge = (level: number | null | undefined) => {
    if (level === 2) return "bg-red-500/15 text-red-400";
    if (level === 1) return "bg-amber-500/15 text-amber-400";
    if (level === 0) return "bg-emerald-500/15 text-emerald-400";
    return "bg-obs-elevated text-obs-secondary";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Lọc theo trạng thái"
        >
          {(
            [
              { key: "all", label: `Tất cả (${rows.length})` },
              { key: "0", label: "An toàn" },
              { key: "1", label: "Cảnh báo" },
              { key: "2", label: "Nguy hiểm" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setStatusFilter(item.key);
                setPage(1);
              }}
              className={`h-9 rounded-obs-md border px-3.5 text-xs font-medium transition-colors ${
                statusFilter === item.key
                  ? "border-obs-accent bg-obs-accent-subtle font-semibold text-obs-accent"
                  : "border-obs-border bg-obs-elevated text-obs-secondary hover:text-obs-primary"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex h-9 items-center gap-1.5 rounded-obs-md border border-obs-border bg-obs-elevated px-3.5 font-mono text-xs font-medium text-obs-primary transition-colors hover:border-obs-accent hover:text-obs-accent disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          {exporting ? "ĐANG XUẤT..." : "XUẤT CSV"}
        </button>
      </div>

      {exportError && (
        <p className="rounded-obs-md border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          {exportError}
        </p>
      )}

      <div className="overflow-x-auto rounded-obs-md border border-obs-border">
        <table className="min-w-full divide-y divide-obs-border text-left text-sm">
          <thead className="bg-obs-bg">
            <tr>
              <th className="obs-label px-4 py-3 font-medium">Thời gian</th>
              <th className="obs-label px-4 py-3 font-medium">Mực nước</th>
              <th className="obs-label px-4 py-3 font-medium">Lượng mưa</th>
              {horizons.map((h) => (
                <th key={h} className="obs-label px-4 py-3 font-medium">
                  Dự báo +{formatHorizon(h)}
                </th>
              ))}
              <th className="obs-label px-4 py-3 font-medium">Chất lượng</th>
              <th className="obs-label px-4 py-3 font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-obs-border bg-obs-surface">
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={5 + horizons.length}
                  className="px-4 py-10 text-center text-xs text-obs-secondary"
                >
                  Không có bản ghi phù hợp.
                </td>
              </tr>
            ) : (
              visible.map((row, idx) => {
                const { selected } = selectModelForecasts(row.inference, {
                  requireReady: false,
                });
                return (
                  <tr
                    key={`${row.telemetry_id ?? row.id ?? row.timestamp}-${idx}`}
                    className="transition-colors hover:bg-obs-elevated/60"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs tabular-nums text-obs-secondary">
                      {formatVnDateTime(row.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-semibold tabular-nums text-obs-primary">
                      {Number(row.water_level_cm).toFixed(1)} cm
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs tabular-nums text-obs-secondary">
                      {Number(row.rain_rate_mmh).toFixed(1)} mm/h
                    </td>
                    {horizons.map((h) => (
                      <td
                        key={h}
                        className="whitespace-nowrap px-4 py-2.5 font-mono text-xs tabular-nums text-obs-primary"
                      >
                        {selected[h] ? `${selected[h].level_cm.toFixed(1)} cm` : "—"}
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                      <span
                        className={`rounded-obs-sm px-2 py-0.5 font-mono text-[11px] font-medium ${
                          row.quality_status === "valid"
                            ? "bg-obs-elevated text-obs-primary"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {row.quality_status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                      <span
                        className={`inline-flex rounded-obs-sm px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${alertBadge(row.alert_level)}`}
                      >
                        {row.alert_label ??
                          (row.alert_level != null && row.alert_level in ALERT_LABELS
                            ? ALERT_LABELS[row.alert_level]
                            : "Chờ dữ liệu")}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-obs-secondary">
          <span className="font-mono tabular-nums">
            Trang {safePage} / {totalPages} ({filtered.length} bản ghi)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Trang trước"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex h-9 w-9 items-center justify-center rounded-obs-md border border-obs-border bg-obs-elevated text-obs-primary hover:border-obs-accent disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Trang sau"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex h-9 w-9 items-center justify-center rounded-obs-md border border-obs-border bg-obs-elevated text-obs-primary hover:border-obs-accent disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
