export type ChartRangeKey = "5m" | "15m" | "1h" | "all";

export interface UserPreferences {
  theme: "light" | "dark";
  historyLimit: number;
  autoSync: boolean;
  fallbackPollSeconds: number;
  defaultChartRange: ChartRangeKey;
  soundAlert: boolean;
}

const PREFS_STORAGE_KEY = "mini_flood_obsidian_prefs";

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "dark",
  historyLimit: 240,
  autoSync: true,
  fallbackPollSeconds: 5,
  defaultChartRange: "15m",
  soundAlert: false,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        theme: parsed.theme === "light" ? "light" : "dark",
        historyLimit:
          typeof parsed.historyLimit === "number" &&
          parsed.historyLimit >= 30 &&
          parsed.historyLimit <= 2000
            ? Math.round(parsed.historyLimit)
            : DEFAULT_PREFERENCES.historyLimit,
        autoSync:
          typeof parsed.autoSync === "boolean"
            ? parsed.autoSync
            : DEFAULT_PREFERENCES.autoSync,
        fallbackPollSeconds:
          typeof parsed.fallbackPollSeconds === "number" &&
          parsed.fallbackPollSeconds >= 2 &&
          parsed.fallbackPollSeconds <= 60
            ? Math.round(parsed.fallbackPollSeconds)
            : DEFAULT_PREFERENCES.fallbackPollSeconds,
        defaultChartRange:
          parsed.defaultChartRange === "5m" ||
          parsed.defaultChartRange === "15m" ||
          parsed.defaultChartRange === "1h" ||
          parsed.defaultChartRange === "all"
            ? parsed.defaultChartRange
            : DEFAULT_PREFERENCES.defaultChartRange,
        soundAlert:
          typeof parsed.soundAlert === "boolean"
            ? parsed.soundAlert
            : DEFAULT_PREFERENCES.soundAlert,
      };
    }
  } catch {
    // Ignore storage access failures.
  }
  return DEFAULT_PREFERENCES;
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage access failures.
  }
}

export function playAlertTone(level: number): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const beeps = level >= 2 ? 2 : 1;
    const freq = level >= 2 ? 880 : 660;

    for (let i = 0; i < beeps; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.22);
      gain.gain.setValueAtTime(0.001, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.22 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.17);
    }

    window.setTimeout(() => {
      void ctx.close();
    }, 600);
  } catch {
    // Ignore audio context blocks when user hasn't interacted yet.
  }
}
