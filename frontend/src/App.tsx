import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, loadStoredAuth } from "./api/client";
import {
  useActiveAlerts,
  useAlertEpisodes,
  useBootstrap,
  useHealth,
  useHistory,
  useMapStations,
  useSnapshot,
  useStationConfig,
  useStations,
  useTelemetryStream,
} from "./api/hooks";
import type { StoredAuth, TelemetryItem } from "./api/types";
import { LevelChart } from "./components/charts/LevelChart";
import { AuthModal } from "./components/auth/AuthModal";
import { KpiGrid } from "./components/kpi/KpiGrid";
import { Header, type AppView } from "./components/layout/Header";
import { FloodMapView } from "./components/map/FloodMapView";
import { SettingsModal, type SettingsSection } from "./components/settings/SettingsModal";
import { WelcomeView } from "./components/welcome/WelcomeView";
import { AlertEpisodeCard, AlertHero } from "./components/status/AlertHero";
import { QualityBanner } from "./components/status/QualityBanner";
import { WaterGauge } from "./components/status/WaterGauge";
import { HistoryTab } from "./components/tabs/HistoryTab";
import { StationsTab } from "./components/tabs/StationsTab";
import { TechTab } from "./components/tabs/TechTab";
import { selectModelForecasts, stationDeviceIds } from "./lib/forecast";
import {
  loadSavedUserLocation,
  saveUserLocation,
  type SavedUserLocation,
} from "./lib/mapDefaults";
import {
  getOperatorStatus,
  getStationMapZoneStatus,
} from "./lib/operatorStatus";
import {
  loadPreferences,
  playAlertTone,
  savePreferences,
  type UserPreferences,
} from "./lib/preferences";
import {
  fetchCurrentAccount,
  loadUserSession,
  logoutAccount,
  saveUserSession,
  type StoredUserSession,
} from "./lib/userAuth";

type TabKey = "history" | "stations" | "tech";

const DEFAULT_FALLBACK_STATION = "mini-flood-station-01";
const DEFAULT_WARNING_CM = 30;
const DEFAULT_OVERFLOW_CM = 40;
const DEFAULT_LIVE_MAX_AGE_SECONDS = 15;
const STALE_CHECK_INTERVAL_MS = 2000;

function computeIsStale(
  latest: TelemetryItem | null,
  liveMaxAgeSeconds: number,
): boolean {
  if (!latest) return false;
  if (latest.stale) return true;
  const ts = Date.parse(latest.timestamp);
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts > liveMaxAgeSeconds * 1000;
}

function useIsTelemetryStale(
  latest: TelemetryItem | null,
  liveMaxAgeSeconds: number,
): boolean {
  const [isStale, setIsStale] = useState(() =>
    computeIsStale(latest, liveMaxAgeSeconds),
  );

  useEffect(() => {
    setIsStale(computeIsStale(latest, liveMaxAgeSeconds));
    if (!latest) return;
    const timer = window.setInterval(() => {
      setIsStale(computeIsStale(latest, liveMaxAgeSeconds));
    }, STALE_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [latest, liveMaxAgeSeconds]);

  return isStale;
}

function useAlertEscalationSound(
  deviceId: string,
  alertLevel: number | null,
  enabled: boolean,
): void {
  const previousLevelRef = useRef<number | null>(null);

  useEffect(() => {
    previousLevelRef.current = null;
  }, [deviceId]);

  useEffect(() => {
    const prev = previousLevelRef.current;
    if (enabled && prev !== null && alertLevel !== null && alertLevel > prev && alertLevel >= 1) {
      playAlertTone(alertLevel);
    }
    if (alertLevel !== null) {
      previousLevelRef.current = alertLevel;
    }
  }, [alertLevel, enabled]);
}

export function App() {
  const queryClient = useQueryClient();
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);
  const [auth] = useState<StoredAuth | null>(loadStoredAuth);
  const [userSession, setUserSession] = useState<StoredUserSession | null>(
    loadUserSession,
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userLocation, setUserLocation] = useState<SavedUserLocation | null>(
    loadSavedUserLocation,
  );
  const [showDemoStations, setShowDemoStations] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSection>("thresholds");
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("history");
  const [activeView, setActiveView] = useState<AppView>(() => {
    if (!loadUserSession()) return "welcome";
    if (window.location.hash === "#station") return "station";
    if (window.location.hash === "#map") return "map";
    return "welcome";
  });

  const isAuthenticated = Boolean(userSession);
  const isAdmin = userSession?.user.role === "admin";
  const effectiveView: AppView = isAuthenticated ? activeView : "welcome";

  const handleUpdateUserLocation = (next: SavedUserLocation | null) => {
    setUserLocation(next);
    saveUserLocation(next);
  };

  const handleLoginSuccess = (session: StoredUserSession) => {
    setUserSession(session);
    saveUserSession(session);
  };

  const handleLogout = () => {
    const token = userSession?.token;
    setUserSession(null);
    saveUserSession(null);
    setSettingsOpen(false);
    setActiveView("welcome");
    window.history.replaceState(null, "", "#welcome");
    if (token) {
      void logoutAccount(token);
    }
  };

  useEffect(() => {
    if (!isAuthenticated && window.location.hash !== "#welcome") {
      setActiveView("welcome");
      window.history.replaceState(null, "", "#welcome");
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const token = userSession?.token;
    if (!token) return;
    let cancelled = false;
    void fetchCurrentAccount(token).then((freshUser) => {
      if (cancelled) return;
      if (!freshUser) {
        setUserSession(null);
        saveUserSession(null);
      } else {
        const updated: StoredUserSession = { token, user: freshUser };
        setUserSession(updated);
        saveUserSession(updated);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChangeView = (nextView: AppView) => {
    if (!isAuthenticated && nextView !== "welcome") {
      setAuthModalOpen(true);
      return;
    }
    setActiveView(nextView);
    const hash =
      nextView === "station"
        ? "#station"
        : nextView === "map"
          ? "#map"
          : "#welcome";
    window.history.replaceState(null, "", hash);
  };

  useEffect(() => {
    document.documentElement.classList.remove("dark");
    savePreferences(preferences);
  }, [preferences]);

  const bootstrapQuery = useBootstrap();
  const healthQuery = useHealth();

  const bootstrap = bootstrapQuery.data;
  const canQueryProtected = Boolean(
    isAuthenticated && bootstrap && (bootstrap.public_read || auth?.key || isAdmin),
  );

  const stationsQuery = useStations(auth, canQueryProtected);
  const fallbackDeviceId = bootstrap?.default_device_id ?? DEFAULT_FALLBACK_STATION;

  const stationIds = useMemo(
    () => stationDeviceIds(stationsQuery.data, fallbackDeviceId),
    [stationsQuery.data, fallbackDeviceId],
  );

  const activeDeviceId = selectedDeviceId || stationIds[0] || fallbackDeviceId;
  const fallbackRefreshMs: number | false = preferences.autoSync
    ? preferences.fallbackPollSeconds * 1000
    : false;

  const snapshotQuery = useSnapshot(
    activeDeviceId,
    auth,
    canQueryProtected,
    fallbackRefreshMs,
  );
  const mapStationsQuery = useMapStations(
    auth,
    canQueryProtected,
    fallbackRefreshMs,
  );
  const activeAlertsQuery = useActiveAlerts(
    auth,
    canQueryProtected,
    fallbackRefreshMs,
  );
  const alertEpisodesQuery = useAlertEpisodes(
    activeDeviceId,
    20,
    auth,
    canQueryProtected,
  );
  const historyQuery = useHistory(
    activeDeviceId,
    preferences.historyLimit,
    auth,
    canQueryProtected,
  );
  const stationConfigQuery = useStationConfig(
    activeDeviceId,
    auth,
    canQueryProtected,
  );

  const stationNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of mapStationsQuery.data?.items ?? []) {
      if (item.display_name && item.display_name.trim()) {
        map[item.device_id] = item.display_name.trim();
      }
    }
    return map;
  }, [mapStationsQuery.data]);

  const authFailed = [
    stationsQuery.error,
    mapStationsQuery.error,
    activeAlertsQuery.error,
    snapshotQuery.error,
    historyQuery.error,
    stationConfigQuery.error,
  ].some((err) => err instanceof ApiError && err.status === 401);

  const { streamState } = useTelemetryStream(
    activeDeviceId,
    preferences.historyLimit,
    auth,
    canQueryProtected && !authFailed,
  );

  const snapshot = snapshotQuery.data;
  const rawLatest = snapshot?.current_inference ?? snapshot?.last_received ?? null;
  const isStale = useIsTelemetryStale(
    rawLatest,
    bootstrap?.live_max_age_seconds ?? DEFAULT_LIVE_MAX_AGE_SECONDS,
  );
  const latest = useMemo(
    () =>
      rawLatest && isStale && !rawLatest.stale
        ? { ...rawLatest, stale: true }
        : rawLatest,
    [rawLatest, isStale],
  );
  const measurement = snapshot?.current_measurement ?? null;
  const operatorStatus = getOperatorStatus(latest);
  const activeAlerts = activeAlertsQuery.data?.items ?? [];
  const activeStationEpisode =
    activeAlerts.find((ep) => ep.device_id === activeDeviceId) ??
    (snapshot?.active_alert_episode?.status === "active"
      ? snapshot.active_alert_episode
      : null);
  const activeStationZone = getStationMapZoneStatus(
    latest,
    activeStationEpisode,
    { offline: snapshot?.device_liveness?.online === false },
  );
  const historyRows = historyQuery.data?.items ?? [];

  useAlertEscalationSound(
    activeDeviceId,
    isStale ? null : latest?.alert_level ?? null,
    isAuthenticated && preferences.soundAlert,
  );

  const { selected: activeForecasts } = useMemo(
    () => selectModelForecasts(latest?.inference),
    [latest?.inference],
  );
  const liveForecasts = isStale ? {} : activeForecasts;

  const warningLevelCm =
    stationConfigQuery.data?.warning_level_cm ??
    latest?.warning_level_cm ??
    DEFAULT_WARNING_CM;
  const overflowLevelCm =
    stationConfigQuery.data?.overflow_level_cm ??
    latest?.overflow_level_cm ??
    DEFAULT_OVERFLOW_CM;

  const openSettingsAt = (section: SettingsSection) => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

  const handleManualRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["stations"] });
    void queryClient.invalidateQueries({ queryKey: ["map-stations"] });
    void queryClient.invalidateQueries({ queryKey: ["active-alerts"] });
    void queryClient.invalidateQueries({ queryKey: ["alert-episodes"] });
    void queryClient.invalidateQueries({ queryKey: ["snapshot", activeDeviceId] });
    void queryClient.invalidateQueries({ queryKey: ["history", activeDeviceId] });
    void queryClient.invalidateQueries({ queryKey: ["station-config", activeDeviceId] });
    void queryClient.invalidateQueries({ queryKey: ["health"] });
  };

  const isRefreshing =
    snapshotQuery.isFetching ||
    historyQuery.isFetching ||
    stationsQuery.isFetching ||
    mapStationsQuery.isFetching ||
    activeAlertsQuery.isFetching;

  const networkError =
    bootstrapQuery.error ??
    (!authFailed ? snapshotQuery.error ?? historyQuery.error : null);

  const tabs = [
    { key: "history", label: "Lịch sử theo dõi" },
    {
      key: "stations",
      label: `Các điểm đo (${stationsQuery.data?.items.length ?? 0})`,
    },
    { key: "tech", label: "Thông tin hệ thống" },
  ] as const;

  const isModelReady = Boolean(
    snapshot?.model_ready ||
      healthQuery.data?.model_ready ||
      healthQuery.data?.model_version,
  );

  return (
    <div className="min-h-screen bg-obs-bg text-obs-primary transition-colors">
      <Header
        activeView={effectiveView}
        onChangeView={handleChangeView}
        deviceId={activeDeviceId}
        stations={stationsQuery.data?.items ?? []}
        stationNames={stationNames}
        onSelectDevice={setSelectedDeviceId}
        onRefresh={handleManualRefresh}
        isRefreshing={isRefreshing}
        streamState={streamState}
        isStale={isStale}
        hasData={Boolean(latest)}
        currentUser={userSession?.user ?? null}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        onOpenSettings={() => openSettingsAt("thresholds")}
      />

      {effectiveView === "welcome" ? (
        <WelcomeView
          currentUser={userSession?.user ?? null}
          deviceId={activeDeviceId}
          stationDisplayName={stationNames[activeDeviceId]}
          stations={mapStationsQuery.data?.items ?? []}
          liveMaxAgeSeconds={
            bootstrap?.live_max_age_seconds ?? DEFAULT_LIVE_MAX_AGE_SECONDS
          }
          latest={latest}
          measurement={measurement}
          operatorStatus={operatorStatus}
          forecasts={liveForecasts}
          warningLevelCm={warningLevelCm}
          overflowLevelCm={overflowLevelCm}
          runtimeMode={bootstrap?.runtime_mode ?? "demo"}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenMap={() => handleChangeView("map")}
          onOpenStationDetail={() => handleChangeView("station")}
        />
      ) : effectiveView === "map" ? (
        <FloodMapView
          stations={mapStationsQuery.data?.items ?? []}
          activeAlerts={activeAlerts}
          activeDeviceId={activeDeviceId}
          liveMaxAgeSeconds={
            bootstrap?.live_max_age_seconds ?? DEFAULT_LIVE_MAX_AGE_SECONDS
          }
          runtimeMode={bootstrap?.runtime_mode ?? "demo"}
          userLocation={userLocation}
          onChangeUserLocation={handleUpdateUserLocation}
          showDemoStations={showDemoStations}
          onToggleDemoStations={setShowDemoStations}
          onSelectStation={setSelectedDeviceId}
          onOpenStationDetail={(deviceId) => {
            setSelectedDeviceId(deviceId);
            handleChangeView("station");
          }}
        />
      ) : (
      <main className="mx-auto max-w-7xl space-y-3.5 px-4 py-4 sm:px-6">
        {networkError && (
          <div className="rounded-obs-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
            Không thể cập nhật dữ liệu. Kiểm tra kết nối tới hệ thống rồi bấm Làm mới.
          </div>
        )}

        <QualityBanner
          lastReceived={snapshot?.last_received ?? null}
          latest={latest}
        />

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {activeStationEpisode && (
            <div className="lg:col-span-4">
              <AlertEpisodeCard
                episode={activeStationEpisode}
                dataLost={activeStationZone.isDataLost}
                dataLostReason={activeStationZone.reason}
              />
            </div>
          )}
          <div className={activeStationEpisode ? "lg:col-span-4" : "lg:col-span-7"}>
            <AlertHero
              latest={latest}
              status={operatorStatus}
              modelReady={isModelReady}
            />
          </div>
          <div className={activeStationEpisode ? "lg:col-span-4" : "lg:col-span-5"}>
            <WaterGauge
              currentLevelCm={measurement?.water_level_cm ?? null}
              warningLevelCm={warningLevelCm}
              overflowLevelCm={overflowLevelCm}
              isStale={isStale}
              onEditThresholds={
                isAdmin ? () => openSettingsAt("thresholds") : undefined
              }
            />
          </div>
        </div>

        <KpiGrid
          waterLevelCm={measurement?.water_level_cm ?? null}
          rainRateMmh={latest?.rain_rate_mmh ?? null}
          rainValid={Boolean(latest?.rain_valid)}
          warningLevelCm={warningLevelCm}
          overflowLevelCm={overflowLevelCm}
          forecasts={activeForecasts}
          expectedHorizons={healthQuery.data?.forecast_horizons_seconds}
          isStale={isStale}
          modelReady={isModelReady}
          inferenceStatus={latest?.inference?.status}
        />

        <LevelChart
          key={activeDeviceId}
          rows={historyRows}
          activeForecasts={activeForecasts}
          warningLevelCm={warningLevelCm}
          overflowLevelCm={overflowLevelCm}
          defaultRange={preferences.defaultChartRange}
        />

        <section className="rounded-obs-lg border border-obs-border bg-obs-surface">
          <div
            role="tablist"
            aria-label="Dữ liệu quan trắc và chẩn đoán"
            className="flex flex-wrap items-center gap-1 border-b border-obs-border px-4 pt-1.5"
          >
            {tabs.map(({ key, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex h-9 items-center border-b-2 px-3 text-xs font-semibold transition-colors ${
                    active
                      ? "border-obs-accent text-obs-accent"
                      : "border-transparent text-obs-secondary hover:text-obs-primary"
                  }`}
                >
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4">
            {activeTab === "history" && (
              <HistoryTab
                deviceId={activeDeviceId}
                rows={historyRows}
                activeForecasts={activeForecasts}
                auth={auth}
                closedEpisodes={alertEpisodesQuery.data?.history ?? []}
              />
            )}
            {activeTab === "stations" && (
              <StationsTab
                stations={stationsQuery.data?.items ?? []}
                mapStations={mapStationsQuery.data?.items ?? []}
                stationNames={stationNames}
                selectedDeviceId={activeDeviceId}
                liveMaxAgeSeconds={
                  bootstrap?.live_max_age_seconds ?? DEFAULT_LIVE_MAX_AGE_SECONDS
                }
                isAdmin={isAdmin}
                onManageStations={(targetId) => {
                  if (targetId) setSelectedDeviceId(targetId);
                  setSettingsSection("location");
                  setSettingsOpen(true);
                }}
                onSelect={(id) => {
                  setSelectedDeviceId(id);
                  setActiveTab("history");
                }}
              />
            )}
            {activeTab === "tech" && <TechTab health={healthQuery.data} />}
          </div>
        </section>
      </main>
      )}

      <SettingsModal
        open={settingsOpen && isAdmin}
        section={settingsSection}
        onChangeSection={setSettingsSection}
        onClose={() => setSettingsOpen(false)}
        deviceId={activeDeviceId}
        stations={mapStationsQuery.data?.items ?? []}
        stationConfig={stationConfigQuery.data}
        preferences={preferences}
        onUpdatePreferences={setPreferences}
        auth={auth}
        authToken={userSession?.token ?? null}
        currentUserId={userSession?.user.id ?? null}
        onStationIdChanged={(oldId, newId) => {
          if (selectedDeviceId === oldId || !selectedDeviceId) {
            setSelectedDeviceId(newId);
          }
        }}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleLoginSuccess}
      />
    </div>
  );
}

export default App;
