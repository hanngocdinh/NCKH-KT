"""Generate alert transitions in an isolated DB. Tests never contact Telegram."""
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from mini_flood.ai_settings import load_ai_config
from mini_flood.config import MiniFloodSettings
from mini_flood.notifications import DeliveryWorker
from mini_flood.schemas import TelemetryPayload
from mini_flood.service import MiniFloodService


def scenarios(tmp_path):
    device = "TEST-MINI-FLOOD"
    service = MiniFloodService(MiniFloodSettings(
        database_path=tmp_path / "scenarios.sqlite3", default_device_id=device,
        ai=load_ai_config("config/ai.demo.json"), runtime_mode="demo",
        notification_worker_enabled=False, mdns_enabled=False,
    ))
    db = service.db
    with db.connect() as conn:
        conn.execute("UPDATE station_configs SET source_type='simulated'")
    start = datetime.now(timezone.utc) - timedelta(hours=1)
    seq = 0
    cases = []

    def capture(expected, title):
        with db.connect() as conn:
            rows = conn.execute("SELECT * FROM alert_events ORDER BY id").fetchall()
        if expected is None:
            assert len(rows) == len(cases), (title, rows[-1]["event_type"])
            return
        assert len(rows) == len(cases) + 1, title
        event = dict(rows[-1])
        assert (event["event_type"], event["alert_level"]) == expected, title
        assert device in event["message"]
        cases.append((title, event))

    def sample(t, water, forecast, expected=None, title="", flags=()):
        nonlocal seq
        seq += 1
        when = start + timedelta(seconds=t)
        payload = TelemetryPayload(device_id=device, boot_id="test", sequence_no=seq,
                                   timestamp=when, water_level_cm=water, rain_rate_mmh=0,
                                   rain_interval_mm=0, quality_flags=list(flags))
        def predict(features, stamp):
            result = service.registry.empty_result("warming_up", "test")
            result.update(status="ready", reason=None)
            for point in result["forecasts"]:
                point["level_cm"] = forecast
            return result

        with patch("mini_flood.service.utc_now", return_value=when), \
             patch("mini_flood.notifications._now", return_value=when), \
             patch.object(service.registry, "predict_detailed", predict):
            service.ingest(payload)
            assert service.ingest(payload)["duplicate"]
        capture(expected, title)

    for t in (0, 5, 10, 15):
        sample(t, 20, 20)
    sample(20, 20, 31, ("escalation", 1), "AI dự báo chạm ngưỡng vàng")
    sample(25, 20, 42, ("escalation", 2), "AI dự báo tràn")
    sample(30, 40, 41, ("sensor_overflow", 2), "Đo được tràn sau dự báo đỏ")
    for t in range(35, 60, 5):
        sample(t, 45, 45)
    sample(60, 45, 45, ("surge_update", 2), "Dâng thêm 5 cm sau 30 giây")
    sample(1860, 45, 45, ("reminder", 2), "Nhắc lại sau 30 phút")
    for t in range(1865, 1880, 5):
        sample(t, 38, 38)
    for t in range(1880, 2000, 5):
        sample(t, 35, 35)
    sample(2000, 35, 35, ("recovery", 1), "Hạ đỏ xuống vàng sau 120 giây")
    sample(2005, 28, 28)
    for t in range(2010, 2130, 5):
        sample(t, 25, 25)
    sample(2130, 25, 25, ("recovery", 0), "Hạ vàng xuống xanh sau 120 giây")
    sample(2135, 30, 20, ("escalation", 1), "Đo đúng 30 cm dù AI dự báo thấp")
    sample(2140, 40, 20, ("escalation", 2), "Đo đúng 40 cm dù AI dự báo thấp")
    sample(2145, 40, 20, ("sensor_fault", 1), "Lỗi cảm biến nước", ["water_sensor_invalid"])
    sample(2150, 40, 20, ("sensor_fault", 1), "Lỗi cả hai cảm biến",
           ["water_sensor_invalid", "rain_sensor_invalid"])
    sample(2155, 40, 20, ("sensor_fault", 1), "Lỗi cảm biến mưa", ["rain_sensor_invalid"])
    sample(2160, 40, 20, ("sensor_recovery", 0), "Hai cảm biến phục hồi")
    with patch("mini_flood.notifications._now", return_value=start + timedelta(seconds=2176)):
        assert service.alerts.check_device_liveness(15) == 1
        assert service.alerts.check_device_liveness(15) == 0
    capture(("device_offline", 1), "Không nhận dữ liệu quá 15 giây")
    sample(2180, 40, 20, ("device_recovery", 0), "Kết nối trạm phục hồi")
    return cases


def test_telegram_scenarios(tmp_path, monkeypatch):
    monkeypatch.setenv("MINI_FLOOD_SMTP_BLOCKED", "1")
    monkeypatch.setenv("MINI_FLOOD_SURGE_STEP_CM", "5")
    monkeypatch.setenv("MINI_FLOOD_SURGE_COOLDOWN_SECONDS", "30")
    cases = scenarios(tmp_path)
    assert len(cases) == 15
    from mini_flood.db import MiniFloodDatabase
    db = MiniFloodDatabase(tmp_path / "outbox.sqlite3")
    sent = []
    worker = DeliveryWorker(db, telegram_sender=lambda msg: (sent.append(msg) is None, ""))
    for title, event in cases:
        db.enqueue_alert(None, event["device_id"], event["event_key"], event["event_type"],
                         event["alert_level"], event["message"])
        assert worker.process_due() == 1, title
        assert sent[-1] == event["message"]
    assert db.delivery_latency()["sent_count"] == len(cases)
