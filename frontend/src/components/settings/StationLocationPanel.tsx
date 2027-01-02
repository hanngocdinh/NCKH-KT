import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Check,
  Copy,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  useRenameStationDeviceId,
  useUpdateStationLocation,
} from "../../api/hooks";
import type { MapStationItem, StoredAuth } from "../../api/types";
import { formatStationDisplayName } from "../../lib/format";
import { geocodePlaces, type GeocodedPlace } from "../../lib/geocoding";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "../../lib/mapDefaults";
import { SelectField } from "../ui/SelectField";

const DEVICE_ID_REGEX = /^[A-Za-z0-9_-]{3,64}$/;

interface StationLocationPanelProps {
  deviceId: string;
  stations: MapStationItem[];
  auth: StoredAuth | null;
  onStationIdChanged?: (oldDeviceId: string, newDeviceId: string) => void;
}

export function StationLocationPanel({
  deviceId,
  stations,
  auth,
  onStationIdChanged,
}: StationLocationPanelProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [targetId, setTargetId] = useState(deviceId);
  const [deviceCode, setDeviceCode] = useState(deviceId);
  const [displayName, setDisplayName] = useState("");
  const [locationDesc, setLocationDesc] = useState("");
  const [latStr, setLatStr] = useState("");
  const [lngStr, setLngStr] = useState("");
  const [sourceType, setSourceType] = useState<"real" | "simulated">("real");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeOpen, setPlaceOpen] = useState(false);
  const [placeLoading, setPlaceLoading] = useState(false);
  const [placeResults, setPlaceResults] = useState<GeocodedPlace[]>([]);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const placeBoxRef = useRef<HTMLDivElement | null>(null);
  const placeAbortRef = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const skipPlaceSearchRef = useRef(false);
  const isDirtyRef = useRef(false);
  const syncedTargetRef = useRef<string | null>(null);

  const updateMutation = useUpdateStationLocation(auth);
  const renameMutation = useRenameStationDeviceId(auth);
  const isSaving = updateMutation.isPending || renameMutation.isPending;

  useEffect(() => {
    if (!isCreating) {
      setTargetId(deviceId);
    }
  }, [deviceId, isCreating]);

  const currentStation = !isCreating
    ? stations.find((s) => s.device_id === targetId)
    : undefined;
  const stationDisplayName = currentStation?.display_name ?? "";
  const stationLocationDesc = currentStation?.location_desc ?? "";
  const stationLatStr =
    typeof currentStation?.latitude === "number"
      ? String(currentStation.latitude)
      : "";
  const stationLngStr =
    typeof currentStation?.longitude === "number"
      ? String(currentStation.longitude)
      : "";
  const stationSourceType: "real" | "simulated" =
    currentStation?.source_type === "simulated" ? "simulated" : "real";

  useEffect(() => {
    if (isCreating) return;
    const switchedStation = syncedTargetRef.current !== targetId;
    if (!switchedStation && isDirtyRef.current) {
      return;
    }
    syncedTargetRef.current = targetId;
    isDirtyRef.current = false;
    setDeviceCode(targetId);
    setDisplayName(stationDisplayName);
    setLocationDesc(stationLocationDesc);
    setLatStr(stationLatStr);
    setLngStr(stationLngStr);
    setSourceType(stationSourceType);
    if (switchedStation) {
      setFeedback(null);
      setPlaceQuery("");
      setPlaceResults([]);
      setPlaceOpen(false);
    }
  }, [
    isCreating,
    targetId,
    stationDisplayName,
    stationLocationDesc,
    stationLatStr,
    stationLngStr,
    stationSourceType,
  ]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard permission errors in restricted contexts.
    }
  };

  const handleStartEditStation = (stationId: string) => {
    setIsCreating(false);
    syncedTargetRef.current = null;
    isDirtyRef.current = false;
    setTargetId(stationId);
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const handleStartCreateStation = () => {
    setIsCreating(true);
    syncedTargetRef.current = null;
    isDirtyRef.current = true;
    setDeviceCode("");
    setDisplayName("");
    setLocationDesc("");
    setLatStr("");
    setLngStr("");
    setSourceType("real");
    setPlaceQuery("");
    setPlaceResults([]);
    setPlaceOpen(false);
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const handleCancelCreate = () => {
    setIsCreating(false);
    syncedTargetRef.current = null;
    isDirtyRef.current = false;
    const fallbackId =
      stations.find((s) => s.device_id === targetId)?.device_id ??
      stations[0]?.device_id ??
      deviceId;
    setTargetId(fallbackId);
    setFeedback(null);
  };

  // Initialize mini Leaflet picker inside Settings
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      zoomControl: true,
    });
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "&copy; Esri, OpenStreetMap contributors",
        maxZoom: 19,
      },
    ).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      isDirtyRef.current = true;
      setLatStr(e.latlng.lat.toFixed(6));
      setLngStr(e.latlng.lng.toFixed(6));
      setFeedback(null);
    });

    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(container);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync pin on mini picker whenever lat/lng change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }

    const lat = latStr.trim() === "" ? NaN : Number(latStr);
    const lng = lngStr.trim() === "" ? NaN : Number(lngStr);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      markerRef.current = L.circleMarker([lat, lng], {
        radius: 8,
        color: "#FFFFFF",
        weight: 3,
        fillColor: "#0866FF",
        fillOpacity: 1,
      }).addTo(map);
      map.setView([lat, lng], Math.max(map.getZoom(), 15));
    }
  }, [latStr, lngStr]);

  // Close place search dropdown on outside click
  useEffect(() => {
    if (!placeOpen) return;
    const onDown = (e: MouseEvent) => {
      if (placeBoxRef.current && !placeBoxRef.current.contains(e.target as Node)) {
        setPlaceOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [placeOpen]);

  // Debounced place geocoding for quick station pinning
  useEffect(() => {
    if (skipPlaceSearchRef.current) {
      skipPlaceSearchRef.current = false;
      return;
    }
    const q = placeQuery.trim();
    if (q.length < 2) {
      placeAbortRef.current?.abort();
      setPlaceResults([]);
      setPlaceLoading(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      placeAbortRef.current?.abort();
      const ctrl = new AbortController();
      placeAbortRef.current = ctrl;
      setPlaceLoading(true);
      try {
        const items = await geocodePlaces(q, ctrl.signal);
        setPlaceResults(items);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setPlaceResults([]);
        }
      } finally {
        if (!ctrl.signal.aborted) setPlaceLoading(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [placeQuery]);

  const handleSelectPlace = (item: GeocodedPlace) => {
    skipPlaceSearchRef.current = true;
    placeAbortRef.current?.abort();
    isDirtyRef.current = true;
    setPlaceQuery(item.title);
    setPlaceOpen(false);
    setLatStr(item.lat.toFixed(6));
    setLngStr(item.lng.toFixed(6));
    setFeedback({
      type: "ok",
      text: `Đã chọn "${item.title}". Bấm "Lưu thông tin trạm" để áp dụng.`,
    });
  };

  const handleUseGps = () => {
    if (!("geolocation" in navigator)) {
      setFeedback({
        type: "err",
        text: "Trình duyệt không hỗ trợ định vị GPS.",
      });
      return;
    }
    setGpsLoading(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        isDirtyRef.current = true;
        setLatStr(pos.coords.latitude.toFixed(6));
        setLngStr(pos.coords.longitude.toFixed(6));
        setFeedback({
          type: "ok",
          text: `Đã lấy toạ độ GPS hiện tại (±${Math.round(pos.coords.accuracy || 20)}m). Bấm "Lưu thông tin trạm" để áp dụng.`,
        });
      },
      () => {
        setGpsLoading(false);
        setFeedback({
          type: "err",
          text: "Không lấy được GPS. Hãy chạm trực tiếp lên bản đồ bên dưới hoặc nhập toạ độ thủ công.",
        });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 10_000 },
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanCode = deviceCode.trim();
    if (!DEVICE_ID_REGEX.test(cleanCode)) {
      setFeedback({
        type: "err",
        text: "Mã thiết bị phải dài 3–64 ký tự và chỉ gồm chữ, số, dấu gạch ngang (-) hoặc gạch dưới (_).",
      });
      return;
    }

    if (
      isCreating &&
      stations.some((s) => s.device_id === cleanCode)
    ) {
      setFeedback({
        type: "err",
        text: `Mã thiết bị '${cleanCode}' đã tồn tại. Hãy chọn trạm đó trong bảng để sửa hoặc nhập mã khác.`,
      });
      return;
    }

    const trimmedLat = latStr.trim();
    const trimmedLng = lngStr.trim();
    const lat = trimmedLat === "" ? null : Number(trimmedLat);
    const lng = trimmedLng === "" ? null : Number(trimmedLng);

    if ((lat === null) !== (lng === null)) {
      setFeedback({
        type: "err",
        text: "Vui lòng nhập đủ cả Vĩ độ và Kinh độ (hoặc để trống cả hai để gỡ khỏi bản đồ).",
      });
      return;
    }
    if (
      lat !== null &&
      lng !== null &&
      (!Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180)
    ) {
      setFeedback({
        type: "err",
        text: "Vĩ độ phải trong [-90, 90] và Kinh độ phải trong [-180, 180].",
      });
      return;
    }

    const payload = {
      display_name: displayName.trim() || null,
      location_desc: locationDesc.trim() || null,
      latitude: lat,
      longitude: lng,
      source_type: sourceType,
    };

    try {
      const oldId = targetId;
      const renamed = !isCreating && cleanCode !== oldId;
      if (renamed) {
        await renameMutation.mutateAsync({
          oldDeviceId: oldId,
          newDeviceId: cleanCode,
        });
        onStationIdChanged?.(oldId, cleanCode);
      }

      await updateMutation.mutateAsync({
        deviceId: cleanCode,
        payload,
      });

      isDirtyRef.current = false;
      syncedTargetRef.current = cleanCode;
      setIsCreating(false);
      setTargetId(cleanCode);
      setDeviceCode(cleanCode);
      if (isCreating) {
        onStationIdChanged?.("", cleanCode);
      }

      setFeedback({
        type: "ok",
        text: isCreating
          ? `Đã thêm trạm mới "${formatStationDisplayName(cleanCode, displayName)}" (mã: ${cleanCode}).`
          : renamed
            ? `Đã đổi mã thiết bị từ "${oldId}" sang "${cleanCode}" và lưu thông tin trạm.`
            : `Đã lưu thông tin trạm ${formatStationDisplayName(cleanCode, displayName)}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể lưu thông tin trạm. Vui lòng kiểm tra lại phiên đăng nhập quản trị.",
      });
    }
  };

  const trimmedCode = deviceCode.trim();
  const isRenaming = !isCreating && trimmedCode !== "" && trimmedCode !== targetId;
  const espDefineSnippet = `#define MINI_FLOOD_DEVICE_ID "${trimmedCode || "mini-flood-station-01"}"`;

  return (
    <div className="space-y-5">
      {/* 1. Table quản lý danh sách trạm & mã IoT */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-obs-primary">
              Danh sách trạm quan trắc
            </h3>
            <p className="mt-0.5 text-xs text-obs-secondary">
              Chọn trạm để chỉnh sửa mã kết nối thiết bị, tên hiển thị hoặc vị trí trên bản đồ.
            </p>
          </div>
          <button
            type="button"
            onClick={handleStartCreateStation}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-obs-md bg-obs-accent px-3 text-xs font-semibold text-obs-on-accent hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Thêm trạm mới
          </button>
        </div>

        <div className="overflow-x-auto rounded-obs-md border border-obs-border bg-obs-surface">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-obs-border bg-obs-bg text-[11px] font-semibold text-obs-secondary">
                <th className="px-3 py-2 whitespace-nowrap">Mã thiết bị</th>
                <th className="px-3 py-2">Trạm &amp; Vị trí</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">Ngưỡng</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obs-border">
              {stations.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-5 text-center text-xs text-obs-secondary"
                  >
                    Chưa có trạm nào. Bấm &ldquo;Thêm trạm mới&rdquo; để tạo mã thiết bị IoT đầu tiên.
                  </td>
                </tr>
              ) : (
                stations.map((st) => {
                  const isEditingRow = !isCreating && st.device_id === targetId;
                  const isSim = st.source_type === "simulated";
                  const hasCoords =
                    typeof st.latitude === "number" &&
                    typeof st.longitude === "number";
                  const warnCm =
                    st.warning_level_cm ??
                    Math.max(0, (st.overflow_level_cm ?? 40) - (st.warning_margin_cm ?? 10));
                  const copyKey = `row:${st.device_id}`;

                  return (
                    <tr
                      key={st.device_id}
                      onClick={() => handleStartEditStation(st.device_id)}
                      className={`cursor-pointer transition-colors ${
                        isEditingRow
                          ? "bg-obs-accent-subtle/60"
                          : "hover:bg-obs-bg/70"
                      }`}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <code className="rounded bg-obs-elevated px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-obs-primary">
                            {st.device_id}
                          </code>
                          <button
                            type="button"
                            title="Sao chép mã thiết bị IoT"
                            aria-label={`Sao chép mã ${st.device_id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyText(copyKey, st.device_id);
                            }}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-obs-secondary hover:border-obs-border hover:bg-obs-surface hover:text-obs-primary"
                          >
                            {copiedKey === copyKey ? (
                              <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="min-w-[180px] px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-obs-primary">
                            {formatStationDisplayName(st.device_id, st.display_name)}
                          </span>
                          <span
                            className={`inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSim
                                ? "bg-obs-accent-subtle text-obs-accent"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isSim ? "Mô phỏng" : "Thực"}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-obs-secondary">
                          <span className="font-mono tabular-nums">
                            {hasCoords
                              ? `${st.latitude!.toFixed(4)}, ${st.longitude!.toFixed(4)}`
                              : "Chưa ghim toạ độ"}
                          </span>
                          {st.location_desc && (
                            <span className="max-w-[240px] truncate">
                              · {st.location_desc}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] whitespace-nowrap tabular-nums text-obs-secondary">
                        {warnCm}/{st.overflow_level_cm ?? 40} cm
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartEditStation(st.device_id);
                          }}
                          className={`rounded-obs-sm border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isEditingRow
                              ? "border-obs-accent bg-obs-accent text-obs-on-accent"
                              : "border-obs-border bg-obs-surface text-obs-primary hover:border-obs-accent hover:text-obs-accent"
                          }`}
                        >
                          {isEditingRow ? "Đang sửa" : "Sửa"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Form chỉnh sửa / thêm trạm & đổi mã mapping IoT */}
      <form
        ref={formRef}
        onSubmit={handleSave}
        className="space-y-4 rounded-obs-md border border-obs-border bg-obs-bg/50 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obs-border pb-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-obs-primary">
              {isCreating
                ? "Thêm trạm mới"
                : `Chỉnh sửa trạm: ${formatStationDisplayName(targetId, stationDisplayName)}`}
            </h4>
            <p className="mt-0.5 text-[11px] text-obs-secondary">
              {isCreating
                ? "Nhập mã kết nối trùng với thiết bị cảm biến ngoài hiện trường và chọn vị trí trạm."
                : "Chỉnh sửa mã kết nối thiết bị, tên hiển thị, nguồn dữ liệu và vị trí bản đồ."}
            </p>
          </div>
          {isCreating && (
            <button
              type="button"
              onClick={handleCancelCreate}
              className="inline-flex h-7 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 text-[11px] font-semibold text-obs-secondary hover:text-obs-primary"
            >
              Huỷ thêm mới
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="flex flex-col gap-1.5">
              <span className="obs-label block">Mã thiết bị</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={64}
                value={deviceCode}
                onChange={(e) => {
                  isDirtyRef.current = true;
                  setDeviceCode(e.target.value);
                  setFeedback(null);
                }}
                placeholder="vd: mini-flood-station-01"
                className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 font-mono text-xs font-semibold text-obs-primary focus:border-obs-accent"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 py-1.5 text-[11px]">
              <code className="truncate font-mono text-obs-secondary">
                {espDefineSnippet}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyText("esp-define", espDefineSnippet)}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-obs-border bg-obs-bg px-2 py-0.5 text-[11px] font-semibold text-obs-primary hover:border-obs-accent hover:text-obs-accent"
              >
                {copiedKey === "esp-define" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Sao chép cấu hình
                  </>
                )}
              </button>
            </div>

            {isRenaming && (
              <p className="rounded-obs-sm border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                Đổi mã từ <strong className="font-mono">{targetId}</strong> sang{" "}
                <strong className="font-mono">{trimmedCode}</strong> sẽ tự động chuyển toàn bộ lịch sử đo và cảnh báo sang mã mới. Nhớ cập nhật trùng mã này trên thiết bị cảm biến.
              </p>
            )}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="obs-label block">Tên hiển thị trạm</span>
            <input
              type="text"
              maxLength={120}
              value={displayName}
              onChange={(e) => {
                isDirtyRef.current = true;
                setDisplayName(e.target.value);
              }}
              placeholder="vd: Trạm Cầu Rồng – Sông Hàn"
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="obs-label block">Nguồn dữ liệu</span>
            <SelectField
              ariaLabel="Nguồn dữ liệu"
              value={sourceType}
              onChange={(val) => {
                isDirtyRef.current = true;
                setSourceType(val as "real" | "simulated");
              }}
              options={[
                { value: "real", label: "Thiết bị thực tế" },
                { value: "simulated", label: "Trạm mô phỏng" },
              ]}
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary"
            />
          </div>

          <label className="block space-y-1.5 sm:col-span-2">
            <span className="obs-label block">Mô tả địa điểm</span>
            <input
              type="text"
              maxLength={240}
              value={locationDesc}
              onChange={(e) => {
                isDirtyRef.current = true;
                setLocationDesc(e.target.value);
              }}
              placeholder="vd: Khu vực chân Cầu Rồng, sông Hàn, TP. Đà Nẵng"
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="obs-label block">Vĩ độ</span>
            <input
              type="number"
              step="any"
              value={latStr}
              onChange={(e) => {
                isDirtyRef.current = true;
                setLatStr(e.target.value);
              }}
              placeholder="vd: 16.061000"
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="obs-label block">Kinh độ</span>
            <input
              type="number"
              step="any"
              value={lngStr}
              onChange={(e) => {
                isDirtyRef.current = true;
                setLngStr(e.target.value);
              }}
              placeholder="vd: 108.227700"
              className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-surface px-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
            />
          </label>
        </div>

        {/* Mini interactive coordinate picker */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-obs-secondary">
              <MapPin className="h-3.5 w-3.5 text-obs-accent" aria-hidden="true" />
              Chạm lên bản đồ để chọn nhanh toạ độ trạm
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUseGps}
                disabled={gpsLoading}
                className="inline-flex h-7 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-surface px-2.5 text-[11px] font-semibold text-obs-primary hover:border-obs-accent disabled:opacity-50"
              >
                <LocateFixed
                  className={`h-3 w-3 text-obs-accent ${gpsLoading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {gpsLoading ? "Đang định vị..." : "Dùng vị trí hiện tại"}
              </button>
              {(latStr || lngStr) && (
                <button
                  type="button"
                  onClick={() => {
                    isDirtyRef.current = true;
                    setLatStr("");
                    setLngStr("");
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-surface px-2 text-[11px] font-medium text-obs-secondary hover:text-red-600"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Xoá toạ độ
                </button>
              )}
            </div>
          </div>

          <div ref={placeBoxRef} className="relative">
            <div className="flex h-9 items-center gap-2 rounded-obs-md border border-obs-border bg-obs-surface px-3 focus-within:border-obs-accent">
              <Search className="h-3.5 w-3.5 shrink-0 text-obs-secondary" aria-hidden="true" />
              <input
                type="text"
                value={placeQuery}
                onFocus={() => setPlaceOpen(true)}
                onChange={(e) => {
                  setPlaceQuery(e.target.value);
                  setPlaceOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (placeResults.length > 0) {
                      handleSelectPlace(placeResults[0]);
                    }
                  }
                }}
                placeholder="Tìm địa chỉ để ghim trạm (vd: Cầu Rồng, Đà Nẵng hoặc Hội An)..."
                aria-label="Tìm địa chỉ để ghim toạ độ trạm"
                className="w-full bg-transparent text-xs text-obs-primary placeholder:text-obs-secondary/80 focus:outline-none"
              />
              {placeLoading && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-obs-accent" aria-hidden="true" />
              )}
              {placeQuery && (
                <button
                  type="button"
                  aria-label="Xoá từ khoá tìm địa chỉ"
                  onClick={() => {
                    setPlaceQuery("");
                    setPlaceResults([]);
                    setPlaceOpen(false);
                  }}
                  className="text-obs-secondary hover:text-obs-primary"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {placeOpen && placeQuery.trim().length >= 2 && (
              <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-obs-md border border-obs-border bg-obs-surface p-1 shadow-lg">
                {placeResults.length > 0 ? (
                  <ul>
                    {placeResults.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectPlace(item)}
                          className="flex w-full items-start gap-2 rounded-obs-sm px-2.5 py-1.5 text-left transition-colors hover:bg-obs-bg"
                        >
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-obs-accent" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-obs-primary">
                              {item.title}
                            </div>
                            <div className="truncate text-[11px] text-obs-secondary">
                              {item.subtitle}
                            </div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : placeLoading ? (
                  <div className="px-2.5 py-2 text-xs text-obs-secondary">
                    Đang tìm địa điểm...
                  </div>
                ) : (
                  <div className="px-2.5 py-2 text-xs text-obs-secondary">
                    Không tìm thấy địa điểm phù hợp.
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            ref={mapContainerRef}
            aria-label="Bản đồ chọn toạ độ trạm"
            className="h-44 w-full overflow-hidden rounded-obs-md border border-obs-border"
          />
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

        <div className="flex justify-end gap-2">
          {isCreating && (
            <button
              type="button"
              onClick={handleCancelCreate}
              className="inline-flex h-9 items-center rounded-obs-md border border-obs-border bg-obs-surface px-3.5 text-xs font-semibold text-obs-secondary hover:text-obs-primary"
            >
              Huỷ
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-9 items-center gap-2 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent hover:opacity-90 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {isSaving
              ? "Đang lưu..."
              : isCreating
                ? "Tạo trạm mới"
                : isRenaming
                  ? "Đổi mã & lưu trạm"
                  : "Lưu thông tin trạm"}
          </button>
        </div>
      </form>
    </div>
  );
}
