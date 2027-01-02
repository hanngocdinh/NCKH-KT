import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { AlertEpisode, MapStationItem, TelemetryItem } from "../../api/types";
import { selectModelForecasts, type ValidatedForecast } from "../../lib/forecast";
import { formatStationDisplayName } from "../../lib/format";
import { geocodePlaces } from "../../lib/geocoding";
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  type SavedUserLocation,
} from "../../lib/mapDefaults";
import {
  getStationMapZoneStatus,
  type OperatorState,
  type StationMapZoneStatus,
} from "../../lib/operatorStatus";
import { useNowMs } from "../../lib/useNowMs";
import { ActiveAlertCardsPanel } from "../status/AlertHero";

type MapMetricMode = "water" | "rain" | "forecast";
type BaseLayerKey = "street" | "satellite";

interface SearchPlaceItem {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  kind: "station" | "place" | "coords";
  stationId?: string;
}

interface ResolvedMapStation {
  device_id: string;
  display_name: string;
  location_desc: string;
  latitude: number | null;
  longitude: number | null;
  source_type: "real" | "simulated";
  isClientDemo: boolean;
  warning_level_cm: number;
  overflow_level_cm: number;
  last_seen_at: string | null;
  latest: TelemetryItem | null;
  measurement: TelemetryItem | null;
  forecasts: Record<number, ValidatedForecast>;
  activeEpisode: AlertEpisode | null;
  zoneStatus: StationMapZoneStatus;
  operatorState: OperatorState;
  statusLabel: string;
}

interface FloodMapViewProps {
  stations: MapStationItem[];
  activeAlerts: AlertEpisode[];
  activeDeviceId: string;
  liveMaxAgeSeconds: number;
  runtimeMode: "real" | "demo";
  userLocation: SavedUserLocation | null;
  onChangeUserLocation: (next: SavedUserLocation | null) => void;
  showDemoStations: boolean;
  onToggleDemoStations: (next: boolean) => void;
  onSelectStation: (deviceId: string) => void;
  onOpenStationDetail: (deviceId: string) => void;
}

const STATION_RADIUS_METERS = 350;

const TILE_CONFIGS: Record<
  BaseLayerKey,
  { url: string; attribution: string; maxZoom: number }
> = {
  street: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri, HERE, Garmin, OpenStreetMap contributors",
    maxZoom: 19,
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "&copy; Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round(km * 1000))} m`;
  return `${km.toFixed(1)} km`;
}

function isPacketStale(
  item: TelemetryItem | null | undefined,
  liveMaxAgeSeconds: number,
  nowMs: number,
): boolean {
  if (!item) return false;
  if (item.stale) return true;
  const ts = Date.parse(item.timestamp);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts > liveMaxAgeSeconds * 1000;
}

function buildClientDemoStations(
  anchorLat: number,
  anchorLng: number,
  nowIso: string,
): ResolvedMapStation[] {
  const bacLatest: TelemetryItem = {
    device_id: "sim-station-bac",
    timestamp: nowIso,
    server_timestamp: nowIso,
    water_level_cm: 28.4,
    rain_rate_mmh: 42.0,
    quality_status: "valid",
    alert_level: 1,
    alert_source: "model",
    water_valid: true,
    rain_valid: true,
    stale: false,
  };
  const namLatest: TelemetryItem = {
    device_id: "sim-station-nam",
    timestamp: nowIso,
    server_timestamp: nowIso,
    water_level_cm: 14.2,
    rain_rate_mmh: 6.5,
    quality_status: "valid",
    alert_level: 0,
    alert_source: "model",
    water_valid: true,
    rain_valid: true,
    stale: false,
  };
  const bacZone = getStationMapZoneStatus(bacLatest, null);
  const namZone = getStationMapZoneStatus(namLatest, null);

  return [
    {
      device_id: "sim-station-bac",
      display_name: "Trạm Kênh Nhánh Bắc",
      location_desc: "Điểm tham chiếu phía Bắc (mô phỏng)",
      latitude: Number((anchorLat + 0.0052).toFixed(6)),
      longitude: Number((anchorLng + 0.0046).toFixed(6)),
      source_type: "simulated",
      isClientDemo: true,
      warning_level_cm: 30,
      overflow_level_cm: 40,
      last_seen_at: nowIso,
      latest: bacLatest,
      measurement: {
        device_id: "sim-station-bac",
        timestamp: nowIso,
        water_level_cm: 28.4,
        rain_rate_mmh: 42.0,
        quality_status: "valid",
      },
      forecasts: {
        15: { horizon_seconds: 15, level_cm: 29.4, status: "ready" },
        30: { horizon_seconds: 30, level_cm: 31.2, status: "ready" },
        60: { horizon_seconds: 60, level_cm: 33.6, status: "ready" },
      },
      activeEpisode: null,
      zoneStatus: bacZone,
      operatorState: bacZone.state,
      statusLabel: bacZone.label,
    },
    {
      device_id: "sim-station-nam",
      display_name: "Trạm Cống Thoát Nam",
      location_desc: "Điểm tham chiếu phía Nam (mô phỏng)",
      latitude: Number((anchorLat - 0.0045).toFixed(6)),
      longitude: Number((anchorLng - 0.0054).toFixed(6)),
      source_type: "simulated",
      isClientDemo: true,
      warning_level_cm: 30,
      overflow_level_cm: 40,
      last_seen_at: nowIso,
      latest: namLatest,
      measurement: {
        device_id: "sim-station-nam",
        timestamp: nowIso,
        water_level_cm: 14.2,
        rain_rate_mmh: 6.5,
        quality_status: "valid",
      },
      forecasts: {
        15: { horizon_seconds: 15, level_cm: 14.5, status: "ready" },
        30: { horizon_seconds: 30, level_cm: 14.8, status: "ready" },
        60: { horizon_seconds: 60, level_cm: 15.1, status: "ready" },
      },
      activeEpisode: null,
      zoneStatus: namZone,
      operatorState: namZone.state,
      statusLabel: namZone.label,
    },
  ];
}

function formatPinMetric(
  station: ResolvedMapStation,
  mode: MapMetricMode,
): string {
  const staleOrMissing =
    station.zoneStatus.visualState === "gray" &&
    station.operatorState !== "unknown";

  if (mode === "rain") {
    if (staleOrMissing || !station.latest || !station.latest.rain_valid) {
      return "Mưa: --";
    }
    return `${station.latest.rain_rate_mmh.toFixed(1)} mm/h`;
  }

  if (mode === "forecast") {
    const horizons = Object.keys(station.forecasts)
      .map(Number)
      .sort((a, b) => a - b);
    const targetH = horizons[horizons.length - 1];
    if (staleOrMissing || targetH === undefined) {
      return "Dự báo: --";
    }
    return `+${targetH}s: ${station.forecasts[targetH].level_cm.toFixed(1)} cm`;
  }

  if (!station.measurement) return "Chờ số đo";
  if (station.zoneStatus.isDataLost) {
    return `${station.measurement.water_level_cm.toFixed(1)} cm (cũ)`;
  }
  return `${station.measurement.water_level_cm.toFixed(1)} cm`;
}

function createStationDivIcon(
  station: ResolvedMapStation,
  metricMode: MapMetricMode,
  isSelected: boolean,
): L.DivIcon {
  const { palette, sublabel, lastAlertSummary } = station.zoneStatus;
  const metricText = escapeHtml(formatPinMetric(station, metricMode));
  const titleText = escapeHtml(station.display_name);

  const shortLastTime = lastAlertSummary
    ? lastAlertSummary.timeText.split(" · ")[0]
    : "";
  const noteLine = sublabel
    ? `<div style="margin-top:1.5px;font-size:8.5px;font-weight:600;color:${palette.border};">${escapeHtml(sublabel)}</div>`
    : lastAlertSummary
      ? `<div style="margin-top:1.5px;font-size:8.5px;font-weight:600;color:${lastAlertSummary.level === 2 ? "#B91C1C" : "#B45309"};">Cuối: ${escapeHtml(lastAlertSummary.label)} · ${escapeHtml(shortLastTime)}</div>`
      : "";

  const selectedOutline = isSelected
    ? "box-shadow: 0 0 0 2px #0866FF, 0 6px 16px rgba(28,43,51,0.2); transform: translate(-50%, -100%) scale(1.03);"
    : "box-shadow: 0 4px 12px rgba(28,43,51,0.16); transform: translate(-50%, -100%);";

  const html = `
    <div style="position:relative;width:0;height:0;">
      <div style="position:absolute;left:0;top:-7px;${selectedOutline}background:#FFFFFF;border:1.5px solid ${palette.border};border-radius:7px;padding:3px 6px;white-space:nowrap;cursor:pointer;transition:transform 120ms ease;">
        <div style="display:flex;align-items:center;gap:4px;">
          <span style="background:${palette.bg};color:${palette.text};border-radius:4px;padding:0.5px 5px;font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:700;">${metricText}</span>
          <span style="max-width:116px;overflow:hidden;text-overflow:ellipsis;font-size:10px;font-weight:600;color:#1C2B33;">${titleText}</span>
        </div>
        <div style="margin-top:1px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-family:'JetBrains Mono',monospace;font-size:8.5px;font-weight:700;color:${palette.border};">
          <span>${escapeHtml(palette.shortTag)}</span>
          ${station.source_type === "real" ? `<span style="color:#047857;font-weight:600;">THỰC</span>` : `<span style="color:#0866FF;font-weight:600;">MÔ PHỎNG</span>`}
        </div>
        ${noteLine}
        <div style="position:absolute;left:50%;bottom:-5px;margin-left:-4.5px;width:9px;height:9px;background:#FFFFFF;border-right:1.5px solid ${palette.border};border-bottom:1.5px solid ${palette.border};transform:rotate(45deg);"></div>
      </div>
    </div>
  `;

  return L.divIcon({
    className: "flood-pin-wrapper",
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createAlertPulseIcon(
  color: string,
  level: "warning" | "danger",
): L.DivIcon {
  const size = level === "danger" ? 36 : 32;
  const duration = level === "danger" ? "1.6s" : "2.2s";
  const borderWidth = level === "danger" ? 2.5 : 2;
  return L.divIcon({
    className: "flood-pin-wrapper",
    html: `<div style="position:relative;width:0;height:0;pointer-events:none;"><span class="flood-zone-pulse-ring" style="width:${size}px;height:${size}px;border:${borderWidth}px solid ${color};background:${color}22;animation-duration:${duration};"></span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createUserGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: "flood-pin-wrapper",
    html: `
      <div style="position:relative;width:20px;height:20px;margin-left:-10px;margin-top:-10px;">
        <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(8,102,255,0.26);"></span>
        <span style="position:absolute;inset:4px;border-radius:9999px;background:#0866FF;border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(8,102,255,0.45);"></span>
      </div>
    `,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

function createSearchPinIcon(label: string): L.DivIcon {
  const safeLabel = escapeHtml(label);
  return L.divIcon({
    className: "flood-pin-wrapper",
    html: `
      <div style="position:relative;width:0;height:0;">
        <div style="position:absolute;left:0;top:-10px;transform:translate(-50%,-100%);background:#1C2B33;color:#FFFFFF;border:1.5px solid #FFFFFF;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:600;white-space:nowrap;max-width:210px;overflow:hidden;text-overflow:ellipsis;box-shadow:0 6px 18px rgba(28,43,51,0.28);">
          ${safeLabel}
        </div>
        <span style="position:absolute;left:-6px;top:-6px;width:12px;height:12px;border-radius:9999px;background:#1C2B33;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(28,43,51,0.4);"></span>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function parseCoordQuery(raw: string): { lat: number; lng: number } | null {
  const m = raw
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function FloodMapView({
  stations,
  activeAlerts,
  activeDeviceId,
  liveMaxAgeSeconds,
  userLocation,
  onChangeUserLocation,
  showDemoStations,
  onToggleDemoStations,
  onSelectStation,
  onOpenStationDetail,
}: FloodMapViewProps) {
  const nowMs = useNowMs();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const searchLayerRef = useRef<L.LayerGroup | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const skipNextGeocodeRef = useRef(false);
  const initialCenteredRef = useRef(Boolean(userLocation));

  const [metricMode, setMetricMode] = useState<MapMetricMode>("water");
  const [baseLayer, setBaseLayer] = useState<BaseLayerKey>("street");
  const [listCollapsed, setListCollapsed] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768,
  );
  const [focusedId, setFocusedId] = useState<string>(activeDeviceId);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [tileOffline, setTileOffline] = useState(false);

  const [searchQuery, setSearchQuery] = useState(
    () => (userLocation?.source === "search" ? userLocation.label ?? "" : ""),
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [remotePlaces, setRemotePlaces] = useState<SearchPlaceItem[]>([]);
  const [searchedPin, setSearchedPin] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(() =>
    userLocation?.source === "search"
      ? {
          lat: userLocation.lat,
          lng: userLocation.lng,
          label: userLocation.label || "Vị trí đã chọn",
        }
      : null,
  );

  const userGps = userLocation?.source === "gps" ? userLocation : null;

  useEffect(() => {
    setFocusedId(activeDeviceId);
  }, [activeDeviceId]);

  const activeAlertByDevice = useMemo(() => {
    const map: Record<string, AlertEpisode> = {};
    for (const ep of activeAlerts) {
      if (ep.status === "active") {
        map[ep.device_id] = ep;
      }
    }
    return map;
  }, [activeAlerts]);

  const realStations = useMemo<ResolvedMapStation[]>(() => {
    return stations.map((item) => {
      const rawLatest = item.current_inference ?? item.last_received ?? null;
      const stale = isPacketStale(rawLatest, liveMaxAgeSeconds, nowMs);
      const latest =
        rawLatest && stale && !rawLatest.stale
          ? { ...rawLatest, stale: true }
          : rawLatest;
      const activeEpisode =
        activeAlertByDevice[item.device_id] ??
        (item.active_alert_episode?.status === "active"
          ? item.active_alert_episode
          : null);
      const zoneStatus = getStationMapZoneStatus(latest, activeEpisode, {
        offline: item.device_liveness?.online === false,
      });
      const { selected } = selectModelForecasts(latest?.inference);

      return {
        device_id: item.device_id,
        display_name: formatStationDisplayName(item.device_id, item.display_name),
        location_desc: item.location_desc?.trim() || "",
        latitude:
          typeof item.latitude === "number" && Number.isFinite(item.latitude)
            ? item.latitude
            : null,
        longitude:
          typeof item.longitude === "number" && Number.isFinite(item.longitude)
            ? item.longitude
            : null,
        source_type: item.source_type === "simulated" ? "simulated" : "real",
        isClientDemo: false,
        warning_level_cm: item.warning_level_cm ?? 30,
        overflow_level_cm: item.overflow_level_cm ?? 40,
        last_seen_at: item.last_seen_at,
        latest,
        measurement: item.current_measurement ?? null,
        forecasts: stale ? {} : selected,
        activeEpisode,
        zoneStatus,
        operatorState: zoneStatus.state,
        statusLabel: zoneStatus.label,
      };
    });
  }, [stations, activeAlertByDevice, liveMaxAgeSeconds, nowMs]);

  const stationDataLoss = useMemo(() => {
    const map: Record<string, { lost: boolean; reason: string | null }> = {};
    for (const st of realStations) {
      map[st.device_id] = {
        lost: st.zoneStatus.isDataLost,
        reason: st.zoneStatus.reason,
      };
    }
    return map;
  }, [realStations]);

  const demoAnchor = useMemo<[number, number]>(() => {
    if (userLocation) return [userLocation.lat, userLocation.lng];
    const firstPinned = realStations.find(
      (s) => s.latitude !== null && s.longitude !== null,
    );
    if (firstPinned && firstPinned.latitude !== null && firstPinned.longitude !== null) {
      return [firstPinned.latitude, firstPinned.longitude];
    }
    return DEFAULT_MAP_CENTER;
  }, [userLocation, realStations]);

  const allStations = useMemo<ResolvedMapStation[]>(() => {
    if (!showDemoStations) return realStations;
    return [
      ...realStations,
      ...buildClientDemoStations(
        demoAnchor[0],
        demoAnchor[1],
        new Date(nowMs).toISOString(),
      ),
    ];
  }, [realStations, showDemoStations, demoAnchor, nowMs]);

  const summary = useMemo(() => {
    let normal = 0;
    let alert = 0;
    let inactive = 0;
    for (const st of allStations) {
      if (st.operatorState === "danger" || st.operatorState === "warning") {
        alert += 1;
      } else if (st.operatorState === "normal") {
        normal += 1;
      } else {
        inactive += 1;
      }
    }
    return { total: allStations.length, normal, alert, inactive };
  }, [allStations]);

  // Initialize Leaflet map once — automatically restore user's area if already provided
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : DEFAULT_MAP_CENTER;
    const initialZoom = userLocation ? 14 : DEFAULT_MAP_ZOOM;

    const map = L.map(container, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: false,
    });

    markersLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);
    searchLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      gpsLayerRef.current = null;
      searchLayerRef.current = null;
    };
  }, []);

  // Switch street / satellite tiles and monitor tile load status
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    setTileOffline(false);

    const cfg = TILE_CONFIGS[baseLayer];
    let loadedAny = false;
    let errorCount = 0;

    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    });

    layer.on("tileload", () => {
      loadedAny = true;
      setTileOffline(false);
    });
    layer.on("tileerror", () => {
      errorCount += 1;
      if (!loadedAny && errorCount >= 3) {
        setTileOffline(true);
      }
    });

    tileLayerRef.current = layer.addTo(map);
  }, [baseLayer]);

  // Fit all pinned stations on initial load when user has not set a custom location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || initialCenteredRef.current) return;
    const pinnedList = realStations.filter(
      (s): s is ResolvedMapStation & { latitude: number; longitude: number } =>
        s.latitude !== null && s.longitude !== null,
    );
    if (pinnedList.length === 0) return;
    if (pinnedList.length === 1) {
      map.setView([pinnedList[0].latitude, pinnedList[0].longitude], 14);
    } else {
      map.fitBounds(
        L.latLngBounds(
          pinnedList.map((s) => [s.latitude, s.longitude] as [number, number]),
        ),
        { padding: [80, 80], maxZoom: 13 },
      );
    }
    initialCenteredRef.current = true;
  }, [realStations]);

  // Render station monitoring radius rings + marker pins
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const station of allStations) {
      if (station.latitude === null || station.longitude === null) continue;
      const isSelected = focusedId === station.device_id;
      const { palette, visualState } = station.zoneStatus;
      const isDanger = visualState === "danger";
      const isWarning = visualState === "warning";
      const isAlerting = isDanger || isWarning;

      // Outer 350 m monitoring radius circle around each placed device
      L.circle([station.latitude, station.longitude], {
        radius: STATION_RADIUS_METERS,
        color: palette.circleStroke,
        weight: isDanger
          ? isSelected
            ? 3.5
            : 2.5
          : isWarning
            ? isSelected
              ? 3
              : 2.5
            : isSelected
              ? 2
              : 1.5,
        dashArray: isAlerting ? undefined : "6 5",
        fillColor: palette.circleFill,
        fillOpacity: isDanger
          ? isSelected
            ? 0.34
            : 0.26
          : isWarning
            ? isSelected
              ? 0.3
              : 0.22
            : visualState === "normal"
              ? isSelected
                ? 0.2
                : 0.13
              : isSelected
                ? 0.16
                : 0.1,
        interactive: false,
      }).addTo(group);

      // Zoom-independent colored halo ring around the device so alert state stays visible at any zoom
      L.circleMarker([station.latitude, station.longitude], {
        radius: isDanger
          ? isSelected
            ? 18
            : 15
          : isWarning
            ? isSelected
              ? 16
              : 14
            : visualState === "normal"
              ? isSelected
                ? 12
                : 10
              : isSelected
                ? 11
                : 9,
        color: palette.circleStroke,
        weight: isAlerting ? 2 : visualState === "normal" ? 1.5 : 1,
        fillColor: palette.circleFill,
        fillOpacity: isDanger
          ? 0.24
          : isWarning
            ? 0.22
            : visualState === "normal"
              ? 0.16
              : 0.1,
        interactive: false,
      }).addTo(group);

      // Subtle concentric pulse ring when station is actively alerting (warning/danger)
      if (isDanger || isWarning) {
        L.marker([station.latitude, station.longitude], {
          icon: createAlertPulseIcon(
            palette.circleStroke,
            isDanger ? "danger" : "warning",
          ),
          interactive: false,
          keyboard: false,
          zIndexOffset: isDanger ? 250 : 150,
        }).addTo(group);
      }

      // Anchor dot at exact station coordinate
      L.circleMarker([station.latitude, station.longitude], {
        radius: isAlerting ? 6.5 : 5,
        color: "#FFFFFF",
        weight: 2,
        fillColor: palette.bg,
        fillOpacity: 1,
        interactive: false,
      }).addTo(group);

      // Interactive label pin
      const marker = L.marker([station.latitude, station.longitude], {
        icon: createStationDivIcon(station, metricMode, isSelected),
        zIndexOffset: isSelected ? 500 : isDanger ? 300 : isWarning ? 200 : 0,
      });
      marker.on("click", () => {
        setFocusedId(station.device_id);
        if (!station.isClientDemo) {
          onSelectStation(station.device_id);
          onOpenStationDetail(station.device_id);
        }
      });
      marker.addTo(group);
    }
  }, [allStations, metricMode, focusedId, onSelectStation, onOpenStationDetail]);

  // Render user GPS blue dot + accuracy radius
  useEffect(() => {
    const group = gpsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!userGps) return;

    L.circle([userGps.lat, userGps.lng], {
      radius: Math.max(userGps.accuracyMeters, 20),
      color: "#0866FF",
      weight: 1.5,
      fillColor: "#0866FF",
      fillOpacity: 0.1,
    }).addTo(group);

    L.marker([userGps.lat, userGps.lng], {
      icon: createUserGpsIcon(),
      interactive: false,
    }).addTo(group);
  }, [userGps]);

  // Render searched location pin
  useEffect(() => {
    const group = searchLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!searchedPin) return;

    L.marker([searchedPin.lat, searchedPin.lng], {
      icon: createSearchPinIcon(searchedPin.label),
      zIndexOffset: 600,
      interactive: false,
    }).addTo(group);
  }, [searchedPin]);

  // Close search dropdown on outside click
  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [searchOpen]);

  // Local matches (coordinates + stations)
  const localMatches = useMemo<SearchPlaceItem[]>(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const items: SearchPlaceItem[] = [];

    const coords = parseCoordQuery(q);
    if (coords) {
      items.push({
        id: `coords:${coords.lat},${coords.lng}`,
        title: `Đi tới toạ độ ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
        subtitle: "Toạ độ địa lý (Vĩ độ, Kinh độ)",
        lat: coords.lat,
        lng: coords.lng,
        kind: "coords",
      });
    }

    const qLower = q.toLowerCase();
    for (const st of allStations) {
      if (st.latitude === null || st.longitude === null) continue;
      if (
        st.display_name.toLowerCase().includes(qLower) ||
        st.location_desc.toLowerCase().includes(qLower) ||
        st.device_id.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `station:${st.device_id}`,
          title: st.display_name,
          subtitle: st.location_desc || `Trạm quan trắc · ${st.statusLabel}`,
          lat: st.latitude,
          lng: st.longitude,
          kind: "station",
          stationId: st.device_id,
        });
      }
    }
    return items;
  }, [searchQuery, allStations]);

  const runPlaceGeocode = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (q.length < 2 || parseCoordQuery(q)) {
      setRemotePlaces([]);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearchLoading(true);
    setSearchError(null);

    try {
      const places = await geocodePlaces(q, controller.signal);
      setRemotePlaces(
        places.map((p) => ({
          ...p,
          kind: "place" as const,
        })),
      );
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      setRemotePlaces([]);
      setSearchError(
        "Không tìm được trực tuyến. Bạn có thể nhập tên trạm hoặc toạ độ (vd: 10.7769, 106.7009).",
      );
    } finally {
      if (!controller.signal.aborted) {
        setSearchLoading(false);
      }
    }
  };

  // Debounced geocoding as user types
  useEffect(() => {
    if (skipNextGeocodeRef.current) {
      skipNextGeocodeRef.current = false;
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2 || parseCoordQuery(q)) {
      searchAbortRef.current?.abort();
      setRemotePlaces([]);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runPlaceGeocode(q);
    }, 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const combinedResults = useMemo(
    () => [...localMatches, ...remotePlaces],
    [localMatches, remotePlaces],
  );

  const handleSelectSearchPlace = (item: SearchPlaceItem) => {
    skipNextGeocodeRef.current = true;
    searchAbortRef.current?.abort();
    setSearchOpen(false);
    setSearchQuery(item.title);
    initialCenteredRef.current = true;

    if (item.kind === "station" && item.stationId) {
      setSearchedPin(null);
      const st = allStations.find((s) => s.device_id === item.stationId);
      if (st) {
        handleFocusStation(st);
        return;
      }
    }

    setSearchedPin({ lat: item.lat, lng: item.lng, label: item.title });
    onChangeUserLocation({
      lat: item.lat,
      lng: item.lng,
      accuracyMeters: 100,
      source: "search",
      label: item.title,
      updatedAt: new Date().toISOString(),
    });
    mapRef.current?.flyTo([item.lat, item.lng], 15, { duration: 0.85 });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (combinedResults.length > 0) {
      handleSelectSearchPlace(combinedResults[0]);
      return;
    }
    setSearchOpen(true);
    void runPlaceGeocode(searchQuery);
  };

  const requestUserGps = () => {
    if (!("geolocation" in navigator)) {
      setMapNotice("Trình duyệt hiện tại không hỗ trợ định vị GPS.");
      return;
    }
    setGpsLoading(true);
    setMapNotice(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracyMeters = Math.round(pos.coords.accuracy || 25);
        setSearchedPin(null);
        onChangeUserLocation({
          lat,
          lng,
          accuracyMeters,
          source: "gps",
          updatedAt: new Date().toISOString(),
        });
        initialCenteredRef.current = true;
        mapRef.current?.flyTo([lat, lng], 15, { duration: 0.85 });
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setMapNotice(
            "Trình duyệt đã từ chối quyền định vị GPS hoặc kết nối chưa dùng HTTPS.",
          );
        } else {
          setMapNotice(
            "Không lấy được tín hiệu GPS lúc này. Vui lòng thử lại sau.",
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 10_000 },
    );
  };

  const handleFocusStation = (station: ResolvedMapStation) => {
    setFocusedId(station.device_id);
    if (!station.isClientDemo) {
      onSelectStation(station.device_id);
    }
    if (station.latitude !== null && station.longitude !== null) {
      mapRef.current?.flyTo([station.latitude, station.longitude], 16, {
        duration: 0.7,
      });
    }
  };

  return (
    <div className="relative h-[calc(100dvh-57px)] w-full overflow-hidden bg-obs-bg">
      {/* Leaflet Canvas */}
      <div
        ref={mapContainerRef}
        aria-label="Bản đồ theo dõi mực nước và cảnh báo ngập lụt"
        className="h-full w-full"
      />

      {/* Top-Center Location Search Bar + Contextual Notices */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-30 flex flex-col items-center gap-2 md:right-[19rem] md:left-[19rem]">
        <div ref={searchBoxRef} className="pointer-events-auto relative w-full max-w-md">
          <form
            onSubmit={handleSearchSubmit}
            className="flex h-10 items-center gap-2 rounded-obs-md border border-obs-border bg-obs-surface/95 px-3 shadow-md backdrop-blur-xs focus-within:border-obs-accent"
          >
            <Search className="h-4 w-4 shrink-0 text-obs-secondary" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Tìm địa điểm hoặc khu vực (vd: Cầu Rồng, Hội An)..."
              aria-label="Tìm kiếm vị trí trên bản đồ"
              className="w-full bg-transparent text-xs text-obs-primary placeholder:text-obs-secondary/80 focus:outline-none"
            />
            {searchLoading && (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-obs-accent" aria-hidden="true" />
            )}
            {(searchQuery || searchedPin) && (
              <button
                type="button"
                aria-label="Xoá tìm kiếm vị trí"
                onClick={() => {
                  setSearchQuery("");
                  setRemotePlaces([]);
                  setSearchError(null);
                  setSearchedPin(null);
                  if (userLocation?.source === "search") {
                    onChangeUserLocation(null);
                  }
                  setSearchOpen(false);
                }}
                className="rounded-obs-sm p-0.5 text-obs-secondary hover:bg-obs-elevated hover:text-obs-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>

          {searchOpen && searchQuery.trim().length > 0 && (
            <div className="absolute top-full right-0 left-0 mt-1.5 max-h-72 overflow-y-auto rounded-obs-md border border-obs-border bg-obs-surface p-1 shadow-xl">
              {combinedResults.length > 0 ? (
                <ul role="listbox" aria-label="Kết quả tìm vị trí">
                  {combinedResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSearchPlace(item)}
                        className="flex w-full items-start gap-2.5 rounded-obs-sm px-2.5 py-2 text-left transition-colors hover:bg-obs-bg"
                      >
                        {item.kind === "station" ? (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-obs-accent" aria-hidden="true" />
                        ) : (
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-obs-secondary" aria-hidden="true" />
                        )}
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
              ) : searchLoading ? (
                <div className="px-3 py-2.5 text-xs text-obs-secondary">
                  Đang tìm địa điểm...
                </div>
              ) : searchError ? (
                <div className="px-3 py-2.5 text-xs text-amber-800">
                  {searchError}
                </div>
              ) : (
                <div className="px-3 py-2.5 text-xs text-obs-secondary">
                  Không tìm thấy địa điểm phù hợp.
                </div>
              )}
            </div>
          )}
        </div>

        {tileOffline && (
          <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-obs-md border border-amber-200 bg-amber-50/95 px-3 py-1.5 text-xs text-amber-900 shadow-sm backdrop-blur-xs">
            <span>
              Không tải được nền bản đồ trực tuyến. Vui lòng kiểm tra kết nối Internet.
            </span>
          </div>
        )}

        {mapNotice && (
          <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-obs-md border border-obs-border bg-obs-surface/95 px-3 py-1.5 text-xs text-obs-primary shadow-md backdrop-blur-xs">
            <span>{mapNotice}</span>
            <button
              type="button"
              aria-label="Đóng thông báo bản đồ"
              onClick={() => setMapNotice(null)}
              className="text-obs-secondary hover:text-obs-primary"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Top-Left Floating Network Summary & Station List */}
      <aside
        aria-label="Tổng quan mạng lưới trạm"
        className="absolute top-16 left-3 z-20 w-72 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-obs-lg border border-obs-border bg-obs-surface/95 shadow-lg backdrop-blur-xs md:top-3"
      >
        <div className="flex items-center justify-between border-b border-obs-border px-3 py-2">
          <span className="text-xs font-bold text-obs-primary">
            Mạng lưới trạm ({summary.total})
          </span>
          <button
            type="button"
            aria-label={listCollapsed ? "Mở danh sách trạm" : "Thu gọn danh sách trạm"}
            onClick={() => setListCollapsed((prev) => !prev)}
            className="rounded-obs-sm p-1 text-obs-secondary hover:bg-obs-elevated hover:text-obs-primary"
          >
            {listCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-3 divide-x divide-obs-border border-b border-obs-border text-center text-[11px]">
          <div className="px-2 py-1.5">
            <div className="font-mono text-sm font-bold text-emerald-700">
              {summary.normal}
            </div>
            <div className="text-[10px] text-obs-secondary">Ổn định</div>
          </div>
          <div className="px-2 py-1.5">
            <div className="font-mono text-sm font-bold text-amber-700">
              {summary.alert}
            </div>
            <div className="text-[10px] text-obs-secondary">Cảnh báo</div>
          </div>
          <div className="px-2 py-1.5">
            <div className="font-mono text-sm font-bold text-obs-secondary">
              {summary.inactive}
            </div>
            <div className="text-[10px] text-obs-secondary">Chờ / Cũ</div>
          </div>
        </div>

        {!listCollapsed && (
          <>
            <div className="max-h-56 divide-y divide-obs-border overflow-y-auto">
              {allStations.map((st) => {
                const active = focusedId === st.device_id;
                const distKm =
                  userGps && st.latitude !== null && st.longitude !== null
                    ? haversineDistanceKm(
                        userGps.lat,
                        userGps.lng,
                        st.latitude,
                        st.longitude,
                      )
                    : null;
                const dotColor = st.zoneStatus.palette.dotClass;

                return (
                  <div
                    key={st.device_id}
                    className={`flex items-center justify-between gap-1.5 px-3 py-2 text-xs transition-colors ${
                      st.isClientDemo ? "animate-station-enter" : ""
                    } ${
                      active
                        ? "bg-obs-accent-subtle"
                        : "hover:bg-obs-elevated/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleFocusStation(st)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-semibold text-obs-primary">
                          {st.display_name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 pl-3.5 text-[10px] text-obs-secondary">
                        <span>{st.statusLabel}</span>
                        {st.latitude === null && <span>· Chưa có toạ độ</span>}
                        {distKm !== null && (
                          <span className="font-mono text-obs-primary">
                            · {formatDistance(distKm)}
                          </span>
                        )}
                        <span
                          className={`rounded px-1 font-mono text-[9px] font-semibold ${
                            st.source_type === "simulated"
                              ? "bg-obs-accent-subtle text-obs-accent"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {st.source_type === "simulated" ? "Mô phỏng" : "Thực"}
                        </span>
                      </div>
                      {st.zoneStatus.sublabel && (
                        <div className="mt-0.5 pl-3.5 text-[10px] font-medium text-amber-800">
                          {st.zoneStatus.sublabel}
                        </div>
                      )}
                      {st.zoneStatus.lastAlertSummary && (
                        <div
                          className={`mt-0.5 pl-3.5 text-[10px] font-medium ${
                            st.zoneStatus.lastAlertSummary.level === 2
                              ? "text-red-700"
                              : "text-amber-700"
                          }`}
                        >
                          Cảnh báo cuối: {st.zoneStatus.lastAlertSummary.label} ·{" "}
                          <span className="font-mono tabular-nums">
                            {st.zoneStatus.lastAlertSummary.timeText}
                          </span>
                        </div>
                      )}
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-xs font-bold tabular-nums text-obs-primary">
                        {st.measurement
                          ? `${st.measurement.water_level_cm.toFixed(1)} cm`
                          : "—"}
                      </span>
                      {!st.isClientDemo && (
                        <button
                          type="button"
                          aria-label={`Xem chi tiết trạm ${st.display_name}`}
                          title="Xem biểu đồ & lịch sử trạm"
                          onClick={() => onOpenStationDetail(st.device_id)}
                          className="flex h-6 w-6 items-center justify-center rounded-obs-sm border border-obs-border bg-obs-surface text-obs-secondary transition-colors hover:border-obs-accent hover:text-obs-accent"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-obs-border bg-obs-bg/70 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`truncate text-[11px] transition-colors duration-200 ${
                    showDemoStations
                      ? "font-semibold text-obs-primary"
                      : "font-medium text-obs-secondary"
                  }`}
                >
                  Trạm mẫu minh hoạ
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors duration-200 ${
                    showDemoStations
                      ? "bg-obs-accent-subtle text-obs-accent"
                      : "bg-obs-elevated text-obs-secondary"
                  }`}
                >
                  2
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={showDemoStations}
                aria-label="Hiện hoặc ẩn trạm mẫu minh hoạ"
                title={showDemoStations ? "Ẩn trạm mẫu minh hoạ" : "Hiện trạm mẫu minh hoạ"}
                onClick={() => onToggleDemoStations(!showDemoStations)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  showDemoStations
                    ? "border-obs-accent bg-obs-accent"
                    : "border-obs-border bg-obs-elevated hover:border-obs-accent/40"
                }`}
              >
                <span
                  className={`pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                    showDemoStations ? "translate-x-[18px]" : "translate-x-[2px]"
                  }`}
                />
              </button>
            </div>
          </>
        )}
      </aside>

      {/* Top-Right Compact Metric Switcher + Event-driven Active Alert Cards */}
      <div className="pointer-events-none absolute top-16 right-3 z-20 flex flex-col items-end gap-2 md:top-3">
        <div
          role="group"
          aria-label="Số liệu hiển thị trên pin bản đồ"
          className="pointer-events-auto hidden items-center gap-0.5 rounded-obs-md border border-obs-border bg-obs-surface/95 p-1 shadow-md backdrop-blur-xs md:inline-flex"
        >
          {(
            [
              { key: "water", label: "Mực nước" },
              { key: "rain", label: "Lượng mưa" },
              { key: "forecast", label: "Dự báo" },
            ] as const
          ).map(({ key, label }) => {
            const active = metricMode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMetricMode(key)}
                className={`inline-flex h-8 items-center whitespace-nowrap rounded-obs-sm px-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-obs-accent text-obs-on-accent"
                    : "text-obs-secondary hover:bg-obs-elevated hover:text-obs-primary"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {activeAlerts.length > 0 && (
          <div className="pointer-events-auto">
            <ActiveAlertCardsPanel
              episodes={activeAlerts}
              stationDataLoss={stationDataLoss}
              onFocusStation={(targetId) => {
                const match = realStations.find((s) => s.device_id === targetId);
                if (match) {
                  handleFocusStation(match);
                } else {
                  setFocusedId(targetId);
                  onSelectStation(targetId);
                }
              }}
              onOpenStationDetail={onOpenStationDetail}
            />
          </div>
        )}
      </div>

      {/* Bottom-Right Essential Map Controls: Basemap + GPS Locate + Zoom */}
      <div className="absolute right-3 bottom-9 z-20 flex items-end gap-2">
        {/* Compact Basemap Switcher */}
        <div
          role="group"
          aria-label="Lớp nền bản đồ"
          className="inline-flex h-10 items-center gap-0.5 rounded-obs-md border border-obs-border bg-obs-surface/95 p-1 shadow-md backdrop-blur-xs"
        >
          {(
            [
              { key: "street", label: "Bản đồ" },
              { key: "satellite", label: "Vệ tinh" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setBaseLayer(item.key)}
              className={`inline-flex h-8 items-center justify-center whitespace-nowrap rounded-obs-sm px-2.5 text-xs font-semibold transition-colors ${
                baseLayer === item.key
                  ? "bg-obs-elevated text-obs-accent"
                  : "text-obs-secondary hover:text-obs-primary"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Vertical GPS + Zoom Stack (Google Maps / Windy Ergonomics) */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={requestUserGps}
            disabled={gpsLoading}
            aria-label="Vị trí của tôi"
            title={
              userGps
                ? "Đưa bản đồ về vị trí GPS của bạn"
                : "Định vị GPS vị trí của bạn"
            }
            className={`flex h-10 w-10 items-center justify-center rounded-obs-md border shadow-md backdrop-blur-xs transition-colors disabled:opacity-50 ${
              userGps
                ? "border-obs-accent bg-obs-accent text-obs-on-accent hover:opacity-90"
                : "border-obs-border bg-obs-surface/95 text-obs-primary hover:border-obs-accent hover:text-obs-accent"
            }`}
          >
            <LocateFixed
              className={`h-4 w-4 ${gpsLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>

          <div
            role="group"
            aria-label="Phóng to hoặc thu nhỏ bản đồ"
            className="flex flex-col overflow-hidden rounded-obs-md border border-obs-border bg-obs-surface/95 shadow-md backdrop-blur-xs"
          >
            <button
              type="button"
              aria-label="Phóng to bản đồ"
              title="Phóng to"
              onClick={() => mapRef.current?.zoomIn()}
              className="flex h-9 w-10 items-center justify-center border-b border-obs-border text-obs-primary transition-colors hover:bg-obs-elevated hover:text-obs-accent"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Thu nhỏ bản đồ"
              title="Thu nhỏ"
              onClick={() => mapRef.current?.zoomOut()}
              className="flex h-9 w-10 items-center justify-center text-obs-primary transition-colors hover:bg-obs-elevated hover:text-obs-accent"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Left Compact Legend Bar */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-20 hidden flex-wrap items-center gap-x-3 gap-y-1 rounded-obs-md border border-obs-border bg-obs-surface/95 px-3 py-1.5 text-[11px] shadow-md backdrop-blur-xs sm:flex">
        <span className="border-r border-obs-border pr-2.5 font-semibold text-obs-primary">
          Vùng giám sát của trạm ({STATION_RADIUS_METERS} m)
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
          <span
            className="h-2.5 w-2.5 rounded-full border border-dashed border-emerald-600 bg-emerald-500/25"
            aria-hidden="true"
          />
          Bình thường
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
          <span
            className="h-2.5 w-2.5 rounded-full border-2 border-amber-600 bg-amber-500/35"
            aria-hidden="true"
          />
          Cảnh báo
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
          <span
            className="h-2.5 w-2.5 rounded-full border-2 border-red-600 bg-red-500/35"
            aria-hidden="true"
          />
          Nguy hiểm
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
          <span
            className="h-2.5 w-2.5 rounded-full border border-dashed border-slate-500 bg-slate-400/20"
            aria-hidden="true"
          />
          Mất kết nối / Đã cũ
        </span>
      </div>
    </div>
  );
}
