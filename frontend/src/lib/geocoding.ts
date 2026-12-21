import { DEFAULT_MAP_CENTER } from "./mapDefaults";

export interface GeocodedPlace {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
}

const BIAS_LNG_LAT = `${DEFAULT_MAP_CENTER[1]},${DEFAULT_MAP_CENTER[0]}`;

function splitPlaceLabel(raw: string): { title: string; subtitle: string } {
  const parts = raw.split(",").map((part) => part.trim()).filter(Boolean);
  return {
    title: parts[0] ?? raw,
    subtitle: parts.slice(1, 4).join(", ") || raw,
  };
}

async function fetchArcgis(
  query: string,
  countryCode: string,
  signal: AbortSignal,
): Promise<GeocodedPlace[]> {
  const params = new URLSearchParams({
    f: "json",
    maxLocations: "5",
    langCode: "vi",
    SingleLine: query,
    location: BIAS_LNG_LAT,
  });
  if (countryCode) params.set("sourceCountry", countryCode);

  const res = await fetch(
    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
    { signal },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = (await res.json()) as {
    candidates?: Array<{ address: string; location?: { x: number; y: number } }>;
  };

  return (data.candidates ?? [])
    .map((cand, idx) => {
      const lat = cand.location?.y;
      const lng = cand.location?.x;
      if (typeof lat !== "number" || typeof lng !== "number") return null;
      return {
        id: `arcgis:${idx}:${lat.toFixed(5)},${lng.toFixed(5)}`,
        ...splitPlaceLabel(cand.address),
        lat,
        lng,
      };
    })
    .filter((item): item is GeocodedPlace => item !== null);
}

async function fetchNominatim(
  query: string,
  countryFilter: string,
  signal: AbortSignal,
): Promise<GeocodedPlace[]> {
  const params = new URLSearchParams({
    format: "json",
    limit: "5",
    "accept-language": "vi",
    q: query,
  });
  if (countryFilter) params.set("countrycodes", countryFilter);

  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    { signal },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const rows = (await res.json()) as Array<{
    place_id: number;
    display_name: string;
    lat: string;
    lon: string;
  }>;

  return rows
    .map((row) => {
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return {
        id: `osm:${row.place_id}`,
        ...splitPlaceLabel(row.display_name),
        lat,
        lng,
      };
    })
    .filter((item): item is GeocodedPlace => item !== null);
}

export async function geocodePlaces(
  rawQuery: string,
  signal: AbortSignal,
): Promise<GeocodedPlace[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  try {
    const vn = await fetchArcgis(q, "VNM", signal);
    return vn.length > 0 ? vn : await fetchArcgis(q, "", signal);
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    const vn = await fetchNominatim(q, "vn", signal);
    return vn.length > 0 ? vn : await fetchNominatim(q, "", signal);
  }
}
