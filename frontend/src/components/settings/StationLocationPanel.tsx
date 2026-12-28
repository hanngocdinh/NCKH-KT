import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2, LocateFixed, MapPin, Save, Search, Trash2, X } from "lucide-react";
import { useUpdateStationLocation } from "../../api/hooks";
import type { MapStationItem, StoredAuth } from "../../api/types";
import { formatStationDisplayName } from "../../lib/format";
import { geocodePlaces, type GeocodedPlace } from "../../lib/geocoding";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "../../lib/mapDefaults";
import { SelectField } from "../ui/SelectField";

interface StationLocationPanelProps {
  deviceId: string;
  stations: MapStationItem[];
  auth: StoredAuth | null;
}

export function StationLocationPanel({
  deviceId,
  stations,
  auth,
}: StationLocationPanelProps) {
  const [targetId, setTargetId] = useState(deviceId);
  const [displayName, setDisplayName] = useState("");
  const [locationDesc, setLocationDesc] = useState("");
  const [latStr, setLatStr] = useState("");
  const [lngStr, setLngStr] = useState("");
  const [sourceType, setSourceType] = useState<"real" | "simulated">("real");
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
  const skipPlaceSearchRef = useRef(false);
  const isDirtyRef = useRef(false);
  const syncedTargetRef = useRef<string | null>(null);

  const updateMutation = useUpdateStationLocation(auth);

  useEffect(() => {
    setTargetId(deviceId);
  }, [deviceId]);

  const currentStation = stations.find((s) => s.device_id === targetId);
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
    const switchedStation = syncedTargetRef.current !== targetId;
    if (!switchedStation && isDirtyRef.current) {
      return;
    }
    syncedTargetRef.current = targetId;
    isDirtyRef.current = false;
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
    targetId,
    stationDisplayName,
    stationLocationDesc,
    stationLatStr,
    stationLngStr,
    stationSourceType,
  ]);

  // Initialize mini Leaflet picker inside Settings
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      zoomControl: true,
    });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      attribution: "&copy; Esri, OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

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
      text: `Đã chọn "${item.title}". Bấm "Lưu vị trí trạm" để lưu vào hệ thống.`,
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
          text: `Đã lấy toạ độ GPS hiện tại (±${Math.round(pos.coords.accuracy || 20)}m). Bấm "Lưu vị trí" để áp dụng.`,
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

    try {
      await updateMutation.mutateAsync({
        deviceId: targetId,
        payload: {
          display_name: displayName.trim() || null,
          location_desc: locationDesc.trim() || null,
          latitude: lat,
          longitude: lng,
          source_type: sourceType,
        },
      });
      isDirtyRef.current = false;
      setFeedback({
        type: "ok",
        text: `Đã lưu vị trí ${formatStationDisplayName(targetId, displayName)} thành công.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể lưu vị trí trạm. Vui lòng kiểm tra lại phiên đăng nhập quản trị.",
      });
    }
  };

  const stationOptions = stations.some((s) => s.device_id === targetId)
    ? stations
    : [{ device_id: targetId } as MapStationItem, ...stations];

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-obs-border pb-3">
        <div>
          <h3 className="text-sm font-bold text-obs-primary">
            Vị trí trạm trên bản đồ
          </h3>
          <p className="mt-0.5 text-xs text-obs-secondary">
            Đặt tên, mô tả và chọn vị trí cho từng điểm theo dõi trên bản đồ
          </p>
        </div>

        <SelectField
          ariaLabel="Chọn trạm cần cấu hình vị trí"
          value={targetId}
          onChange={setTargetId}
          menuAlign="right"
          options={stationOptions.map((st) => ({
            value: st.device_id,
            label: formatStationDisplayName(st.device_id, st.display_name),
          }))}
          className="h-9 min-w-[180px] rounded-obs-md border border-obs-border bg-obs-bg px-3 text-xs font-medium text-obs-primary"
        />
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
            placeholder="vd: Trạm Cầu Kênh Tẻ"
            className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-xs text-obs-primary focus:border-obs-accent"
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
            className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-xs text-obs-primary"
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
            placeholder="vd: Cống thoát nước cổng sau trường, phường..."
            className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 text-xs text-obs-primary focus:border-obs-accent"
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
            placeholder="vd: 16.054407"
            className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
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
            placeholder="vd: 108.202167"
            className="h-9 w-full rounded-obs-md border border-obs-border bg-obs-bg px-3 font-mono text-xs text-obs-primary focus:border-obs-accent"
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
              className="inline-flex h-7 items-center gap-1 rounded-obs-sm border border-obs-border bg-obs-elevated px-2.5 text-[11px] font-semibold text-obs-primary hover:border-obs-accent disabled:opacity-50"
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
          <div className="flex h-9 items-center gap-2 rounded-obs-md border border-obs-border bg-obs-bg px-3 focus-within:border-obs-accent">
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

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="inline-flex h-9 items-center gap-2 rounded-obs-md bg-obs-accent px-4 text-xs font-semibold text-obs-on-accent hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          {updateMutation.isPending ? "Đang lưu..." : "Lưu vị trí trạm"}
        </button>
      </div>
    </form>
  );
}
