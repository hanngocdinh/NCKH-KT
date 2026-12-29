"""Run with the optional pgserver package against a fresh disposable cluster."""
import os
from datetime import datetime, timezone

import pytest


def test_postgres_ingest_delivery_and_restart(tmp_path, monkeypatch):
    pgserver = pytest.importorskip("pgserver")
    import psycopg
    from mini_flood.config import MiniFloodSettings
    from mini_flood.db import SCHEMA
    from mini_flood.postgres import provision, create_app_role
    from mini_flood.service import MiniFloodService
    from mini_flood.schemas import TelemetryPayload

    server = pgserver.get_server(tmp_path / "cluster")
    url = server.get_uri()
    with psycopg.connect(url) as owner:
        provision(owner, SCHEMA)
        create_app_role(owner, os.urandom(16).hex())
    from psycopg.conninfo import conninfo_to_dict
    from urllib.parse import urlencode
    params = conninfo_to_dict(url)
    params["user"] = "mini_flood_app"
    monkeypatch.setenv("MINI_FLOOD_ADMIN_PASSWORD", os.urandom(16).hex())
    settings = MiniFloodSettings(database_path="postgresql:///?" + urlencode(params))
    service = MiniFloodService(settings)
    device = settings.default_device_id
    sample = TelemetryPayload(device_id=device, sequence_no=1, timestamp=datetime.now(timezone.utc),
                              water_level_cm=35, rain_rate_mmh=0, rain_interval_mm=0)
    service.ingest(sample)
    service.ingest(sample)
    db = service.db
    assert db.counts() == {"telemetry": 1, "pending_deliveries": 2}
    assert db.latest(device)["alert_level"] == 1
    assert db.list_station_configs_with_last_seen()[0]["last_seen_at"]
    assert db.station_last_seen()[0]["last_seen_at"]
    delivery = db.claim_delivery()
    db.update_delivery(delivery["id"], True, "", delivery["claim_token"])
    assert db.delivery_latency()["sent_count"] == 1
    with pytest.raises(ValueError), db.atomic():
        db.set_state("rollback", 1)
        raise ValueError
    db.pg.pool.close()
    new = MiniFloodService(settings)
    assert new.db.get_state("rollback") is None
    assert new.db.history(device)[0]["alert_level"] == 1
    assert new.snapshot(device)["alert_state"]["alert_level"] == 1
    new.db.pg.pool.close()
