import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "../../lib/mapDefaults";
import type { OperatorState } from "../../lib/operatorStatus";

export interface MiniMapPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  state: OperatorState;
  label?: string;
}

interface MiniStationMapProps {
  pins: MiniMapPin[];
  onOpenFullMap: () => void;
}

const PIN_COLORS: Record<OperatorState, string> = {
  danger: "#DC2626",
  warning: "#D97706",
  normal: "#059669",
  stale: "#475569",
  waiting: "#475569",
  unknown: "#475569",
};

export function MiniStationMap({ pins, onOpenFullMap }: MiniStationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
      attributionControl: true,
    });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      attribution: "&copy; Esri, OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (pins.length === 0) return;

    for (const pin of pins) {
      const color = PIN_COLORS[pin.state];
      const isDanger = pin.state === "danger";
      const isWarning = pin.state === "warning";
      const isAlerting = isDanger || isWarning;

      L.circle([pin.lat, pin.lng], {
        radius: 350,
        color,
        weight: isAlerting ? 2.5 : 1.5,
        dashArray: isAlerting ? undefined : "5 4",
        fillColor: color,
        fillOpacity: isDanger ? 0.28 : isWarning ? 0.24 : pin.state === "normal" ? 0.14 : 0.1,
      }).addTo(layer);

      L.circleMarker([pin.lat, pin.lng], {
        radius: isDanger ? 16 : isWarning ? 14 : pin.state === "normal" ? 11 : 9,
        color,
        weight: isAlerting ? 2 : 1.2,
        fillColor: color,
        fillOpacity: isDanger ? 0.24 : isWarning ? 0.22 : pin.state === "normal" ? 0.15 : 0.1,
        interactive: false,
      }).addTo(layer);

      if (isDanger || isWarning) {
        const size = isDanger ? 34 : 30;
        const duration = isDanger ? "1.6s" : "2.2s";
        L.marker([pin.lat, pin.lng], {
          icon: L.divIcon({
            className: "flood-pin-wrapper",
            html: `<div style="position:relative;width:0;height:0;pointer-events:none;"><span class="flood-zone-pulse-ring" style="width:${size}px;height:${size}px;border:2px solid ${color};background:${color}22;animation-duration:${duration};"></span></div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
          interactive: false,
          keyboard: false,
        }).addTo(layer);
      }

      const tooltipText = pin.label ? `${pin.name} · ${pin.label}` : pin.name;
      const tooltipEl = document.createElement("span");
      tooltipEl.textContent = tooltipText;

      L.circleMarker([pin.lat, pin.lng], {
        radius: isAlerting ? 7.5 : 6.5,
        color: "#FFFFFF",
        weight: 2.5,
        fillColor: color,
        fillOpacity: 1,
      })
        .bindTooltip(tooltipEl, {
          permanent: true,
          direction: "top",
          offset: [0, -8],
        })
        .addTo(layer);
    }

    if (pins.length === 1) {
      map.setView([pins[0].lat, pins[0].lng], 15);
    } else {
      map.fitBounds(
        L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])),
        { paddingTopLeft: [48, 58], paddingBottomRight: [48, 30], maxZoom: 15 },
      );
    }
  }, [pins]);

  return (
    <div className="relative h-full min-h-72 w-full overflow-hidden rounded-obs-md border border-obs-border">
      <div
        ref={containerRef}
        aria-label="Bản đồ thu nhỏ các điểm đặt trạm"
        className="h-full w-full"
      />
      {pins.length === 0 && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-obs-md border border-obs-border bg-obs-surface/95 px-3 py-1.5 text-xs font-medium text-obs-secondary shadow-sm backdrop-blur-xs">
          Khu vực Đà Nẵng – Hội An · Nhấn để mở bản đồ đầy đủ &amp; định vị GPS
        </div>
      )}
      <button
        type="button"
        onClick={onOpenFullMap}
        aria-label="Mở bản đồ đầy đủ"
        className="absolute inset-0 z-10 cursor-pointer bg-transparent"
      />
    </div>
  );
}
