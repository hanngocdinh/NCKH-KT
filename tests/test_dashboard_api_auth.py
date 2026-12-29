from datetime import datetime, timezone

from fastapi.testclient import TestClient

from conftest import make_bundle
from mini_flood.config import MiniFloodSettings
from mini_flood_api import create_app


def _make_app_client(
    tmp_path,
    *,
    dashboard_api_key: str | None = "dash-secret",
    dashboard_public_read: bool = False,
    frontend_dist=None,
):
    make_bundle(tmp_path / "models")
    settings = MiniFloodSettings(
        database_path=tmp_path / "dash_auth.sqlite3",
        model_dir=tmp_path / "models",
        device_api_key="device-secret",
        dashboard_api_key=dashboard_api_key,
        dashboard_public_read=dashboard_public_read,
        notification_worker_enabled=False,
    )
    return TestClient(create_app(settings, frontend_dist=frontend_dist))


def test_dashboard_key_authorizes_dashboard_but_not_telemetry(tmp_path):
    with _make_app_client(tmp_path, dashboard_api_key="dash-secret") as client:
        bootstrap = client.get("/api/v2/ui/bootstrap")
        assert bootstrap.status_code == 200
        body = bootstrap.json()
        assert body["dashboard_key_configured"] is True
        assert body["public_read"] is False
        assert "device-secret" not in bootstrap.text
        assert "dash-secret" not in bootstrap.text

        # Unauthenticated dashboard read is rejected
        assert client.get("/api/v2/stations").status_code == 401

        # Dashboard key can read and update station config
        dash_headers = {"X-Dashboard-Key": "dash-secret"}
        assert client.get("/api/v2/stations", headers=dash_headers).status_code == 200
        assert (
            client.get(
                "/api/v2/stations/mini-flood-station-01/snapshot", headers=dash_headers
            ).status_code
            == 200
        )
        assert (
            client.get(
                "/api/v2/stations/mini-flood-station-01/history", headers=dash_headers
            ).status_code
            == 200
        )
        put_resp = client.put(
            "/api/v2/stations/mini-flood-station-01/config",
            headers=dash_headers,
            json={
                "overflow_level_cm": 50.0,
                "warning_margin_cm": 12.0,
                "hysteresis_cm": 2.0,
                "recovery_hold_seconds": 60,
            },
        )
        assert put_resp.status_code == 200
        assert put_resp.json()["warning_level_cm"] == 38.0

        # Dashboard key MUST NOT be accepted on telemetry ingest endpoint
        telemetry_body = {
            "schema_version": 1,
            "device_id": "mini-flood-station-01",
            "sequence_no": 1,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "rain_interval_mm": 0.1,
            "rain_rate_mmh": 5.0,
            "water_level_cm": 15.0,
            "quality_flags": [],
        }
        assert (
            client.post(
                "/api/v2/telemetry", json=telemetry_body, headers=dash_headers
            ).status_code
            == 401
        )
        assert (
            client.post(
                "/api/v2/telemetry",
                json=telemetry_body,
                headers={"X-Device-Key": "device-secret"},
            ).status_code
            == 200
        )


def test_public_read_allows_get_but_protects_writes(tmp_path):
    with _make_app_client(
        tmp_path, dashboard_api_key="dash-secret", dashboard_public_read=True
    ) as client:
        assert client.get("/api/v2/stations").status_code == 200
        assert (
            client.get("/api/v2/stations/mini-flood-station-01/snapshot").status_code
            == 200
        )
        assert (
            client.get("/api/v2/stations/mini-flood-station-01/history").status_code
            == 200
        )
        assert (
            client.get("/api/v2/stations/mini-flood-station-01/config").status_code
            == 200
        )

        # Write endpoints still require a valid key even when public_read=True
        assert (
            client.put(
                "/api/v2/stations/mini-flood-station-01/config",
                json={
                    "overflow_level_cm": 45.0,
                    "warning_margin_cm": 10.0,
                    "hysteresis_cm": 2.0,
                    "recovery_hold_seconds": 60,
                },
            ).status_code
            == 401
        )
        assert (
            client.post("/api/v2/notifications/test?device_id=mini-flood-station-01")
            .status_code
            == 401
        )
        assert (
            client.post(
                "/api/v2/notifications/test?device_id=mini-flood-station-01",
                headers={"X-Dashboard-Key": "dash-secret"},
            ).status_code
            == 200
        )


def test_built_frontend_spa_is_served_even_when_built_after_startup(tmp_path):
    fake_dist = tmp_path / "dist"
    secret_outside = tmp_path / "outside.txt"
    secret_outside.write_text("do-not-leak", encoding="utf-8")

    with _make_app_client(
        tmp_path, dashboard_api_key="dash-secret", frontend_dist=fake_dist
    ) as client:
        # Before npm run build creates dist/index.html -> 404
        assert client.get("/").status_code == 404

        # Simulate npm run build completing while uvicorn is already running
        (fake_dist / "assets").mkdir(parents=True)
        (fake_dist / "index.html").write_text(
            "<!doctype html><title>Giám sát Mực nước</title>",
            encoding="utf-8",
        )
        (fake_dist / "assets" / "app.js").write_text(
            "console.log('ready');", encoding="utf-8"
        )

        root_resp = client.get("/")
        assert root_resp.status_code == 200
        assert "Giám sát Mực nước" in root_resp.text

        asset_resp = client.get("/assets/app.js")
        assert asset_resp.status_code == 200
        assert "ready" in asset_resp.text

        # Unknown /api/* routes still return 404 JSON
        assert client.get("/api/v2/does-not-exist").status_code == 404

        # Path traversal attempt never leaks files outside dist
        traversal = client.get("/..%2Foutside.txt")
        assert "do-not-leak" not in traversal.text



def test_public_dashboard_does_not_expose_notification_settings_or_destinations(tmp_path):
    with _make_app_client(tmp_path, dashboard_public_read=True) as client:
        headers = {"X-Dashboard-Key": "dash-secret"}
        for path in ("config", "deliveries"):
            assert client.get("/api/v2/notifications/" + path).status_code == 401
        client.post("/api/v2/notifications/test", headers=headers)
        report = client.get("/api/v2/notifications/deliveries", headers=headers).json()
        assert not report["worker"]
        assert len(report["items"]) == 2
        assert all(item["status"] == "pending" and "message" not in item for item in report["items"])
