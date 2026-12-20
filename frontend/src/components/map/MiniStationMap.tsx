import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { OperatorState } from "../../lib/operatorStatus";

export interface MiniMapPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  state: OperatorState;
}

interface MiniStationMapProps {
  pins: MiniMapPin[];
  onOpenFullMap: () => void;
}

const DEFAULT_CENTER: [number, number] = [10.7769, 106.7009];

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
      center: DEFAULT_CENTER,
      zoom: 13,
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
      L.circle([pin.lat, pin.lng], {
        radius: 350,
        color: PIN_COLORS[pin.state],
        weight: 1.5,
        dashArray: "5 4",
        fillColor: PIN_COLORS[pin.state],
        fillOpacity: 0.14,
      }).addTo(layer);

      L.circleMarker([pin.lat, pin.lng], {
        radius: 7,
        color: "#FFFFFF",
        weight: 2.5,
        fillColor: PIN_COLORS[pin.state],
        fillOpacity: 1,
      })
        .bindTooltip(pin.name, {
          permanent: true,
          direction: "top",
          offset: [0, -8],
        })
        .addTo(layer);
    }

    if (pins.length === 1) {
      map.setView([pins[0].lat, pins[0].lng], 16);
    } else {
      map.fitBounds(
        L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])),
        { padding: [40, 40], maxZoom: 16 },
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
        <div className="absolute inset-x-4 top-4 z-10 rounded-obs-md border border-obs-border bg-obs-surface/95 px-3 py-2 text-xs text-obs-secondary shadow-sm">
          Chưa có trạm nào được gán toạ độ. Vào Cài đặt → Vị trí trạm để cấu hình.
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
