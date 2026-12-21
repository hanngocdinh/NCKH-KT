export const DEFAULT_MAP_CENTER: [number, number] = [15.975, 108.255];
export const DEFAULT_MAP_ZOOM = 11;

export interface SavedUserLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  source: "gps" | "search";
  label?: string;
  updatedAt: string;
}

const STORAGE_KEY = "mini_flood_user_location_v1";

export function loadSavedUserLocation(): SavedUserLocation | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedUserLocation>;
    if (
      typeof parsed.lat === "number" &&
      typeof parsed.lng === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng) &&
      parsed.lat >= -90 &&
      parsed.lat <= 90 &&
      parsed.lng >= -180 &&
      parsed.lng <= 180
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        accuracyMeters:
          typeof parsed.accuracyMeters === "number" && Number.isFinite(parsed.accuracyMeters)
            ? parsed.accuracyMeters
            : 40,
        source: parsed.source === "search" ? "search" : "gps",
        label: typeof parsed.label === "string" ? parsed.label : undefined,
        updatedAt:
          typeof parsed.updatedAt === "string"
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveUserLocation(location: SavedUserLocation | null): void {
  try {
    if (!location) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(location));
  } catch {
    // Ignore storage quota / private mode errors
  }
}
