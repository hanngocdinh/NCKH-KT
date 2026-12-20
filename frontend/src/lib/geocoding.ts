export interface GeocodedPlace {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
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
  });
  if (countryCode) params.set("sourceCountry", countryCode);

  const res = await fetch(
    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
    { signal },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = (await res.json()) as {
    candidates?: Array<{
      address: string;
      location?: { x: number; y: number };
    }>;
  };

  return (data.candidates ?? [])
    .map((cand, idx) => {
      const lat = cand.location?.y;
      const lng = cand.location?.x;
      if (typeof lat !== "number" || typeof lng !== "number") return null;
      const parts = cand.address.split(",").map((p) => p.trim());
      return {
        id: `arcgis:${idx}:${lat.toFixed(5)},${lng.toFixed(5)}`,
        title: parts[0] || cand.address,
        subtitle: parts.slice(1, 4).join(", ") || cand.address,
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
      const parts = row.display_name.split(",").map((p) => p.trim());
      return {
        id: `osm:${row.place_id}`,
        title: parts[0] || row.display_name,
        subtitle: parts.slice(1, 4).join(", ") || row.display_name,
        lat,
        lng,
      };
    })
    .filter((item): item is GeocodedPlace => item !== null);
}

/**
 * Search places by address/name (Vietnam-first, global fallback).
 * Uses ArcGIS World Geocoder with OpenStreetMap Nominatim fallback.
 */
export async function geocodePlaces(
  rawQuery: string,
  signal: AbortSignal,
): Promise<GeocodedPlace[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  try {
    const vn = await fetchArcgis(q, "VNM", signal);
    if (vn.length > 0) return vn;
    return await fetchArcgis(q, "", signal);
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    const vn = await fetchNominatim(q, "vn", signal);
    if (vn.length > 0) return vn;
    return await fetchNominatim(q, "", signal);
  }
}
