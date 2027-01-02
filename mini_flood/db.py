from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator
from .notification_settings import load_notification_config


SCHEMA = """
CREATE TABLE IF NOT EXISTS telemetry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    boot_id TEXT NOT NULL DEFAULT 'legacy',
    sequence_no INTEGER NOT NULL,
    experiment_id TEXT NOT NULL DEFAULT 'unassigned',
    scenario TEXT,
    schema_version INTEGER NOT NULL DEFAULT 1,
    timestamp TEXT NOT NULL,
    server_timestamp TEXT NOT NULL,
    rain_interval_mm REAL NOT NULL,
    rain_rate_mmh REAL NOT NULL,
    water_level_cm REAL NOT NULL,
    quality_flags TEXT NOT NULL,
    quality_status TEXT NOT NULL,
    sample_interval_ms INTEGER,
    sample_age_ms INTEGER NOT NULL DEFAULT 0,
    UNIQUE(device_id, boot_id, sequence_no)
);
CREATE INDEX IF NOT EXISTS idx_telemetry_device_time
    ON telemetry(device_id, timestamp);

CREATE TABLE IF NOT EXISTS station_configs (
    device_id TEXT PRIMARY KEY,
    overflow_level_cm REAL NOT NULL,
    warning_margin_cm REAL NOT NULL,
    hysteresis_cm REAL NOT NULL,
    recovery_hold_seconds INTEGER NOT NULL,
    display_name TEXT,
    location_desc TEXT,
    latitude REAL,
    longitude REAL,
    source_type TEXT NOT NULL DEFAULT 'real',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS forecasts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telemetry_id INTEGER NOT NULL UNIQUE,
    model_version TEXT NOT NULL,
    features_json TEXT NOT NULL,
    forecast_15m_cm REAL,
    forecast_30m_cm REAL,
    alert_level INTEGER NOT NULL,
    main_factor TEXT,
    safety_override INTEGER NOT NULL DEFAULT 0,
    horizon_unit TEXT NOT NULL DEFAULT 'minutes',
    inference_status TEXT NOT NULL DEFAULT 'warming_up',
    inference_mode TEXT NOT NULL DEFAULT 'model',
    forecasts_json TEXT NOT NULL DEFAULT '{}',
    upper_bounds_json TEXT NOT NULL DEFAULT '{}',
    ood INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(telemetry_id) REFERENCES telemetry(id)
);

CREATE TABLE IF NOT EXISTS alert_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telemetry_id INTEGER,
    device_id TEXT NOT NULL,
    event_key TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    alert_level INTEGER NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(telemetry_id) REFERENCES telemetry(id)
);

CREATE TABLE IF NOT EXISTS delivery_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_event_id INTEGER NOT NULL,
    channel TEXT NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    next_attempt_at TEXT NOT NULL,
    last_error TEXT,
    claim_token TEXT,
    claimed_until TEXT,
    sent_at TEXT,
    UNIQUE(alert_event_id, channel),
    FOREIGN KEY(alert_event_id) REFERENCES alert_events(id)
);

CREATE TABLE IF NOT EXISTS system_state (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inference_runs (
    telemetry_id INTEGER PRIMARY KEY REFERENCES telemetry(id),
    trace_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notification_channels (
    channel TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    config_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
"""


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class MiniFloodDatabase:
    def __init__(
        self,
        path: Path | str,
        default_station: dict[str, Any] | None = None,
    ):
        self.pg = None
        if isinstance(path, str) and not path.strip():
            raise RuntimeError(
                "MINI_FLOOD_DATABASE_URL is required (PostgreSQL/Supabase)."
            )
        if isinstance(path, str) and path.startswith(("postgresql://", "postgres://")):
            if not os.getenv("MINI_FLOOD_ADMIN_PASSWORD"):
                raise RuntimeError("MINI_FLOOD_ADMIN_PASSWORD is required for PostgreSQL")
            from .postgres import PostgresStore
            self.pg = PostgresStore(path)
        else:
            self.path = Path(path)
        self.default_station = default_station
        self._transactions = threading.local()
        self.delivery_config = load_notification_config()
        self.telegram_only = os.getenv("MINI_FLOOD_SMTP_BLOCKED") == "1"
        if not self.pg:
            self.path.parent.mkdir(parents=True, exist_ok=True)
        self.initialize()

    def _migrate_telemetry_boot_id(self) -> None:
        """Nâng DB V2 cũ mà không xóa lịch sử telemetry/forecast."""
        conn = sqlite3.connect(self.path, timeout=10)
        try:
            table = conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='telemetry'"
            ).fetchone()
            if table is None:
                return
            columns = {
                row[1] for row in conn.execute("PRAGMA table_info(telemetry)").fetchall()
            }
            if "boot_id" in columns:
                return

            conn.execute("PRAGMA foreign_keys = OFF")
            conn.executescript(
                """
                BEGIN IMMEDIATE;
                CREATE TABLE telemetry_boot_migration (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device_id TEXT NOT NULL,
                    boot_id TEXT NOT NULL DEFAULT 'legacy',
                    sequence_no INTEGER NOT NULL,
                    experiment_id TEXT NOT NULL DEFAULT 'unassigned',
                    scenario TEXT,
                    schema_version INTEGER NOT NULL DEFAULT 1,
                    timestamp TEXT NOT NULL,
                    server_timestamp TEXT NOT NULL,
                    rain_interval_mm REAL NOT NULL,
                    rain_rate_mmh REAL NOT NULL,
                    water_level_cm REAL NOT NULL,
                    quality_flags TEXT NOT NULL,
                    quality_status TEXT NOT NULL,
                    sample_interval_ms INTEGER,
                    sample_age_ms INTEGER NOT NULL DEFAULT 0,
                    UNIQUE(device_id, boot_id, sequence_no)
                );
                INSERT INTO telemetry_boot_migration (
                    id, device_id, boot_id, sequence_no, experiment_id, scenario, schema_version,
                    timestamp, server_timestamp, rain_interval_mm,
                    rain_rate_mmh, water_level_cm, quality_flags, quality_status,
                    sample_interval_ms, sample_age_ms
                )
                SELECT
                    id, device_id, 'legacy', sequence_no, experiment_id, NULL, 1,
                    timestamp, server_timestamp, rain_interval_mm,
                    rain_rate_mmh, water_level_cm, quality_flags, quality_status,
                    NULL, 0
                FROM telemetry;
                DROP TABLE telemetry;
                ALTER TABLE telemetry_boot_migration RENAME TO telemetry;
                COMMIT;
                """
            )
        except Exception:
            if conn.in_transaction:
                conn.rollback()
            raise
        finally:
            conn.close()

    def _migrate_v3_columns(self) -> None:
        with sqlite3.connect(self.path, timeout=10) as conn:
            telemetry_columns = {
                row[1] for row in conn.execute("PRAGMA table_info(telemetry)").fetchall()
            }
            telemetry_additions = {
                "scenario": "TEXT",
                "schema_version": "INTEGER NOT NULL DEFAULT 1",
                "sample_interval_ms": "INTEGER",
                "sample_age_ms": "INTEGER NOT NULL DEFAULT 0",
            }
            for name, definition in telemetry_additions.items():
                if name not in telemetry_columns:
                    conn.execute(f"ALTER TABLE telemetry ADD COLUMN {name} {definition}")

            forecast_columns = {
                row[1] for row in conn.execute("PRAGMA table_info(forecasts)").fetchall()
            }
            forecast_additions = {
                "horizon_unit": "TEXT NOT NULL DEFAULT 'minutes'",
                "inference_status": "TEXT NOT NULL DEFAULT 'warming_up'",
                "inference_mode": "TEXT NOT NULL DEFAULT 'legacy'",
                "forecasts_json": "TEXT NOT NULL DEFAULT '{}'",
                "upper_bounds_json": "TEXT NOT NULL DEFAULT '{}'",
                "ood": "INTEGER NOT NULL DEFAULT 0",
            }
            for name, definition in forecast_additions.items():
                if name not in forecast_columns:
                    conn.execute(f"ALTER TABLE forecasts ADD COLUMN {name} {definition}")
            delivery_columns = {row[1] for row in conn.execute("PRAGMA table_info(delivery_attempts)")}
            for name in ("claim_token", "claimed_until"):
                if name not in delivery_columns:
                    conn.execute(f"ALTER TABLE delivery_attempts ADD COLUMN {name} TEXT")

            station_columns = {
                row[1] for row in conn.execute("PRAGMA table_info(station_configs)").fetchall()
            }
            station_additions = {
                "display_name": "TEXT",
                "location_desc": "TEXT",
                "latitude": "REAL",
                "longitude": "REAL",
                "source_type": "TEXT NOT NULL DEFAULT 'real'",
            }
            for name, definition in station_additions.items():
                if name not in station_columns:
                    conn.execute(f"ALTER TABLE station_configs ADD COLUMN {name} {definition}")

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        current = getattr(self._transactions, "connection", None)
        if current is not None:
            yield current
            return
        if self.pg:
            with self.pg.connect() as conn:
                yield conn
            return
        conn = sqlite3.connect(self.path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    @contextmanager
    def atomic(self):
        """One ingestion is committed with all its state/trace, or rolled back for retry."""
        with self.connect() as conn:
            if self.pg:
                conn.execute("SELECT pg_advisory_xact_lock(724316)")
            else:
                conn.execute("BEGIN IMMEDIATE")
            self._transactions.connection = conn
            try:
                yield
            except BaseException:
                conn.rollback()
                raise
            finally:
                self._transactions.connection = None

    def initialize(self) -> None:
        if not self.pg:
            self._migrate_telemetry_boot_id()
            with self.connect() as conn:
                conn.executescript(SCHEMA)
            self._migrate_v3_columns()
        self._ensure_default_admin()
        if self.default_station:
            self.create_station_config_if_missing(**self.default_station)

    @staticmethod
    def _station_row(row: sqlite3.Row | None) -> dict[str, Any] | None:
        if row is None:
            return None
        item = dict(row)
        item["warning_level_cm"] = round(
            float(item["overflow_level_cm"]) - float(item["warning_margin_cm"]), 4
        )
        return item

    def create_station_config_if_missing(
        self,
        device_id: str,
        overflow_level_cm: float,
        warning_margin_cm: float,
        hysteresis_cm: float,
        recovery_hold_seconds: int,
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO station_configs (
                    device_id, overflow_level_cm, warning_margin_cm,
                    hysteresis_cm, recovery_hold_seconds, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(device_id) DO NOTHING
                """,
                (
                    device_id, overflow_level_cm, warning_margin_cm,
                    hysteresis_cm, recovery_hold_seconds, utc_now().isoformat(),
                ),
            )

    def get_station_config(self, device_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM station_configs WHERE device_id = ?", (device_id,)
            ).fetchone()
        return self._station_row(row)

    def upsert_station_config(
        self,
        device_id: str,
        overflow_level_cm: float,
        warning_margin_cm: float,
        hysteresis_cm: float,
        recovery_hold_seconds: int,
        display_name: str | None = None,
        location_desc: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        source_type: str | None = None,
    ) -> dict[str, Any]:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO station_configs (
                    device_id, overflow_level_cm, warning_margin_cm,
                    hysteresis_cm, recovery_hold_seconds,
                    display_name, location_desc, latitude, longitude, source_type,
                    updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, 'real'), ?)
                ON CONFLICT(device_id) DO UPDATE SET
                    overflow_level_cm=excluded.overflow_level_cm,
                    warning_margin_cm=excluded.warning_margin_cm,
                    hysteresis_cm=excluded.hysteresis_cm,
                    recovery_hold_seconds=excluded.recovery_hold_seconds,
                    display_name=COALESCE(excluded.display_name, station_configs.display_name),
                    location_desc=COALESCE(excluded.location_desc, station_configs.location_desc),
                    latitude=COALESCE(excluded.latitude, station_configs.latitude),
                    longitude=COALESCE(excluded.longitude, station_configs.longitude),
                    source_type=COALESCE(?, station_configs.source_type),
                    updated_at=excluded.updated_at
                """,
                (
                    device_id, overflow_level_cm, warning_margin_cm,
                    hysteresis_cm, recovery_hold_seconds,
                    display_name, location_desc, latitude, longitude, source_type,
                    utc_now().isoformat(),
                    source_type,
                ),
            )
        item = self.get_station_config(device_id)
        assert item is not None
        return item

    def update_station_location(
        self,
        device_id: str,
        *,
        display_name: str | None,
        location_desc: str | None,
        latitude: float | None,
        longitude: float | None,
        source_type: str = "real",
        default_thresholds: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        clean_name = display_name.strip() if display_name and display_name.strip() else None
        clean_desc = location_desc.strip() if location_desc and location_desc.strip() else None
        now = utc_now().isoformat()
        existing = self.get_station_config(device_id)
        with self.connect() as conn:
            if existing is None:
                defaults = default_thresholds or {
                    "overflow_level_cm": 40.0,
                    "warning_margin_cm": 10.0,
                    "hysteresis_cm": 2.0,
                    "recovery_hold_seconds": 120,
                }
                conn.execute(
                    """
                    INSERT INTO station_configs (
                        device_id, overflow_level_cm, warning_margin_cm,
                        hysteresis_cm, recovery_hold_seconds,
                        display_name, location_desc, latitude, longitude, source_type,
                        updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        device_id,
                        defaults["overflow_level_cm"],
                        defaults["warning_margin_cm"],
                        defaults["hysteresis_cm"],
                        defaults["recovery_hold_seconds"],
                        clean_name,
                        clean_desc,
                        latitude,
                        longitude,
                        source_type,
                        now,
                    ),
                )
            else:
                conn.execute(
                    """
                    UPDATE station_configs
                    SET display_name = ?,
                        location_desc = ?,
                        latitude = ?,
                        longitude = ?,
                        source_type = ?,
                        updated_at = ?
                    WHERE device_id = ?
                    """,
                    (
                        clean_name,
                        clean_desc,
                        latitude,
                        longitude,
                        source_type,
                        now,
                        device_id,
                    ),
                )
        item = self.get_station_config(device_id)
        assert item is not None
        return item

    def list_station_configs_with_last_seen(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT c.*, MAX(t.server_timestamp) AS last_seen_at
                FROM station_configs c
                LEFT JOIN telemetry t ON t.device_id = c.device_id
                GROUP BY c.device_id
                ORDER BY MAX(t.server_timestamp) IS NULL, last_seen_at DESC, c.device_id ASC
                """
            ).fetchall()
        result: list[dict[str, Any]] = []
        for row in rows:
            parsed = self._station_row(row)
            if parsed is not None:
                result.append(parsed)
        return result

    @staticmethod
    def _rewrite_device_id_in_json(value: Any, old_id: str, new_id: str) -> Any:
        if isinstance(value, dict):
            return {
                k: (new_id if k == "device_id" and v == old_id else MiniFloodDatabase._rewrite_device_id_in_json(v, old_id, new_id))
                for k, v in value.items()
            }
        if isinstance(value, list):
            return [MiniFloodDatabase._rewrite_device_id_in_json(item, old_id, new_id) for item in value]
        return value

    def rename_station_device_id(self, old_device_id: str, new_device_id: str) -> dict[str, Any]:
        old_id = old_device_id.strip()
        new_id = new_device_id.strip()
        now = utc_now().isoformat()
        state_prefixes = (
            "last_live:",
            "active_experiment:",
            "alert_state:",
            "water_overflow:",
            "snapshot:",
            "device_liveness:",
            "sensor_state:",
            "alert_episode:",
            "alert_episode_history:",
        )
        with self.atomic():
            with self.connect() as conn:
                existing_old = conn.execute(
                    "SELECT 1 FROM station_configs WHERE device_id = ?",
                    (old_id,),
                ).fetchone()
                if existing_old is None:
                    raise KeyError(f"Không tìm thấy trạm '{old_id}'")
                if old_id == new_id:
                    item = self.get_station_config(old_id)
                    assert item is not None
                    return item

                conflict_station = conn.execute(
                    "SELECT 1 FROM station_configs WHERE device_id = ?",
                    (new_id,),
                ).fetchone()
                conflict_telemetry = conn.execute(
                    "SELECT 1 FROM telemetry WHERE device_id = ? LIMIT 1",
                    (new_id,),
                ).fetchone()
                conflict_alerts = conn.execute(
                    "SELECT 1 FROM alert_events WHERE device_id = ? LIMIT 1",
                    (new_id,),
                ).fetchone()
                if conflict_station or conflict_telemetry or conflict_alerts:
                    raise ValueError(f"Mã thiết bị '{new_id}' đã tồn tại trong hệ thống")

                conn.execute(
                    "UPDATE station_configs SET device_id = ?, updated_at = ? WHERE device_id = ?",
                    (new_id, now, old_id),
                )
                conn.execute(
                    "UPDATE telemetry SET device_id = ? WHERE device_id = ?",
                    (new_id, old_id),
                )
                conn.execute(
                    "UPDATE alert_events SET device_id = ? WHERE device_id = ?",
                    (new_id, old_id),
                )
                for prefix in state_prefixes:
                    old_key = f"{prefix}{old_id}"
                    new_key = f"{prefix}{new_id}"
                    row = conn.execute(
                        "SELECT value_json FROM system_state WHERE key = ?",
                        (old_key,),
                    ).fetchone()
                    if row is None:
                        continue
                    try:
                        parsed = json.loads(row["value_json"])
                        rewritten = self._rewrite_device_id_in_json(parsed, old_id, new_id)
                        new_json = json.dumps(rewritten, ensure_ascii=False)
                    except Exception:
                        new_json = row["value_json"]
                    conn.execute("DELETE FROM system_state WHERE key = ?", (old_key,))
                    conn.execute(
                        """
                        INSERT INTO system_state (key, value_json, updated_at)
                        VALUES (?, ?, ?)
                        ON CONFLICT(key) DO UPDATE SET
                            value_json = excluded.value_json,
                            updated_at = excluded.updated_at
                        """,
                        (new_key, new_json, now),
                    )
        item = self.get_station_config(new_id)
        assert item is not None
        return item

    def insert_telemetry(
        self,
        payload: dict[str, Any],
        quality_status: str,
        experiment_id: str = "unassigned",
        scenario: str | None = None,
    ) -> tuple[int, bool]:
        now = utc_now().isoformat()
        with self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO telemetry (
                    device_id, boot_id, sequence_no, experiment_id, scenario, schema_version,
                    timestamp, server_timestamp,
                    rain_interval_mm, rain_rate_mmh, water_level_cm,
                    quality_flags, quality_status, sample_interval_ms, sample_age_ms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(device_id, boot_id, sequence_no) DO NOTHING RETURNING id
                """,
                (
                    payload["device_id"], payload.get("boot_id", "legacy"),
                    payload["sequence_no"], experiment_id, scenario,
                    payload.get("schema_version", 1), payload["timestamp"], payload.get("server_timestamp", now),
                    payload["rain_interval_mm"], payload["rain_rate_mmh"], payload["water_level_cm"],
                    json.dumps(payload.get("quality_flags", []), ensure_ascii=False), quality_status,
                    payload.get("sample_interval_ms"), payload.get("sample_age_ms", 0),
                ),
            )
            inserted = cur.fetchone()
            if inserted:
                return int(inserted["id"]), False
            row = conn.execute(
                """SELECT id FROM telemetry
                   WHERE device_id = ? AND boot_id = ? AND sequence_no = ?""",
                (
                    payload["device_id"], payload.get("boot_id", "legacy"),
                    payload["sequence_no"],
                ),
            ).fetchone()
            if row is None:
                raise RuntimeError("Missing duplicate telemetry row")
            return int(row["id"]), True

    def get_recent_telemetry(
        self, device_id: str, end_time: datetime, minutes: int = 65, boot_id: str | None = None
    ) -> list[dict[str, Any]]:
        start = end_time - timedelta(minutes=minutes)
        with self.connect() as conn:
            sql = """
                SELECT * FROM telemetry
                WHERE device_id = ? AND timestamp BETWEEN ? AND ?
            """
            params: list[Any] = [device_id, start.isoformat(), end_time.isoformat()]
            if boot_id is not None:
                sql += " AND boot_id = ?"
                params.append(boot_id)
            sql += " ORDER BY timestamp ASC, sequence_no ASC"
            rows = conn.execute(sql, params).fetchall()
        return [dict(row) for row in rows]

    def save_forecast(
        self,
        telemetry_id: int,
        model_version: str,
        features: dict[str, float],
        forecasts: dict[int, float | None],
        alert_level: int,
        main_factor: str,
        safety_override: bool,
        inference_status: str,
    ) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO forecasts (
                    telemetry_id, model_version, features_json,
                    forecast_15m_cm, forecast_30m_cm, alert_level,
                    main_factor, safety_override, inference_status, inference_mode,
                    forecasts_json, upper_bounds_json, ood, created_at, horizon_unit
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seconds')
                ON CONFLICT(telemetry_id) DO UPDATE SET
                    model_version=excluded.model_version, features_json=excluded.features_json,
                    forecast_15m_cm=excluded.forecast_15m_cm, forecast_30m_cm=excluded.forecast_30m_cm,
                    alert_level=excluded.alert_level, main_factor=excluded.main_factor,
                    safety_override=excluded.safety_override, inference_status=excluded.inference_status,
                    inference_mode=excluded.inference_mode, forecasts_json=excluded.forecasts_json,
                    upper_bounds_json=excluded.upper_bounds_json, ood=excluded.ood,
                    created_at=excluded.created_at, horizon_unit=excluded.horizon_unit
                """,
                (
                    telemetry_id,
                    model_version,
                    json.dumps(features, ensure_ascii=False),
                    forecasts.get(15 * 60),
                    None,
                    alert_level,
                    main_factor,
                    int(safety_override),
                    inference_status,
                    "model",
                    json.dumps({str(k): v for k, v in forecasts.items()}),
                    json.dumps({str(k): None for k in forecasts}),
                    0,
                    utc_now().isoformat(),
                ),
            )

    @staticmethod
    def _inference(item: dict[str, Any]) -> dict[str, Any] | None:
        if item.get("model_version") is None:
            return None
        try:
            forecasts = json.loads(item.get("forecasts_json") or "{}")
            upper_bounds = json.loads(item.get("upper_bounds_json") or "{}")
        except (json.JSONDecodeError, TypeError):
            forecasts, upper_bounds = {}, {}
        return {
            "status": item.get("inference_status", "warming_up"),
            "mode": item.get("inference_mode", "legacy"),
            "model_version": item.get("model_version"),
            "forecasts": [
                {
                    "horizon_seconds": int(horizon) * (60 if item.get("horizon_unit", "minutes") == "minutes" else 1),
                    "horizon_minutes": (int(horizon) if item.get("horizon_unit", "minutes") == "minutes" else
                                        int(horizon) / 60 if int(horizon) % 60 == 0 else None),
                    "level_cm": value,
                    "upper_p90_cm": upper_bounds.get(str(horizon)),
                }
                for horizon, value in sorted(forecasts.items(), key=lambda pair: int(pair[0]))
            ],
            "ood": bool(item.get("ood", 0)),
        }

    def latest(self, device_id: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT t.*, i.trace_json, f.model_version, f.features_json,
                       f.forecast_15m_cm, f.forecast_30m_cm, f.alert_level,
                       f.main_factor, f.safety_override, f.inference_status,
                       f.inference_mode, f.forecasts_json, f.upper_bounds_json, f.ood, f.horizon_unit,
                       c.overflow_level_cm, c.warning_margin_cm, c.hysteresis_cm,
                       c.recovery_hold_seconds,
                       (c.overflow_level_cm - c.warning_margin_cm) AS warning_level_cm
                FROM telemetry t
                LEFT JOIN forecasts f ON f.telemetry_id = t.id
                LEFT JOIN inference_runs i ON i.telemetry_id = t.id
                LEFT JOIN station_configs c ON c.device_id = t.device_id
                WHERE t.device_id = ? ORDER BY t.timestamp DESC, t.id DESC LIMIT 1
                """,
                (device_id,),
            ).fetchone()
        if row is None:
            return None
        item = dict(row)
        if isinstance(item.get("quality_flags"), str):
            item["quality_flags"] = json.loads(item["quality_flags"])
        level = item.get("alert_level")
        item["alert_label"] = {0: "An toàn", 1: "Cảnh báo", 2: "Nguy hiểm"}.get(level)
        if item.get("safety_override") is not None:
            item["safety_override"] = bool(item["safety_override"])
        item["inference"] = self._inference(item)
        if item.get("features_json"):
            item["features"] = json.loads(item.pop("features_json"))
        item.pop("forecasts_json", None)
        item.pop("upper_bounds_json", None)
        self._attach_trace(item)
        return item

    def history(self, device_id: str, limit: int = 500) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT t.*, i.trace_json, f.model_version, f.forecast_15m_cm, f.forecast_30m_cm,
                       f.alert_level, f.main_factor, f.safety_override,
                       f.inference_status, f.inference_mode, f.forecasts_json,
                       f.upper_bounds_json, f.ood, f.horizon_unit,
                       c.overflow_level_cm,
                       (c.overflow_level_cm - c.warning_margin_cm) AS warning_level_cm
                FROM telemetry t
                LEFT JOIN forecasts f ON f.telemetry_id = t.id
                LEFT JOIN inference_runs i ON i.telemetry_id = t.id
                LEFT JOIN station_configs c ON c.device_id = t.device_id
                WHERE t.device_id = ? ORDER BY t.timestamp DESC, t.id DESC LIMIT ?
                """,
                (device_id, limit),
            ).fetchall()
        output = []
        for row in rows:
            item = dict(row)
            if isinstance(item.get("quality_flags"), str):
                item["quality_flags"] = json.loads(item["quality_flags"])
            item["alert_label"] = {0: "An toàn", 1: "Cảnh báo", 2: "Nguy hiểm"}.get(
                item.get("alert_level")
            )
            if item.get("safety_override") is not None:
                item["safety_override"] = bool(item["safety_override"])
            item["inference"] = self._inference(item)
            item.pop("forecasts_json", None)
            item.pop("upper_bounds_json", None)
            self._attach_trace(item)
            output.append(item)
        return output

    FLOOD_EPISODE_EVENT_TYPES = ("escalation", "sensor_overflow", "surge_update", "recovery")
    ALERT_LEVEL_LABELS = {0: "Bình thường", 1: "Cảnh báo", 2: "Nguy hiểm"}

    def get_state(self, key: str, default: Any = None) -> Any:
        with self.connect() as conn:
            row = conn.execute("SELECT value_json FROM system_state WHERE key = ?", (key,)).fetchone()
        return json.loads(row["value_json"]) if row else default

    def _get_state_with_presence(self, key: str) -> tuple[bool, Any]:
        with self.connect() as conn:
            row = conn.execute("SELECT value_json FROM system_state WHERE key = ?", (key,)).fetchone()
        if row is None:
            return False, None
        return True, json.loads(row["value_json"])

    @staticmethod
    def _normalize_episode_forecasts(
        forecasts: dict[int, float | None] | list[dict[str, Any]] | None,
    ) -> tuple[list[dict[str, Any]], float | None, int | None]:
        items: list[dict[str, Any]] = []
        if isinstance(forecasts, dict):
            for horizon, value in forecasts.items():
                if value is None:
                    continue
                try:
                    h = int(horizon)
                    v = float(value)
                except (TypeError, ValueError):
                    continue
                items.append({"horizon_seconds": h, "level_cm": round(v, 2)})
        elif isinstance(forecasts, list):
            for entry in forecasts:
                if not isinstance(entry, dict):
                    continue
                if entry.get("status") not in (None, "ready"):
                    continue
                raw_h = entry.get("horizon_seconds")
                raw_v = entry.get("level_cm")
                if raw_h is None or raw_v is None:
                    continue
                try:
                    h = int(raw_h)
                    v = float(raw_v)
                except (TypeError, ValueError):
                    continue
                items.append({"horizon_seconds": h, "level_cm": round(v, 2)})
        items.sort(key=lambda entry: entry["horizon_seconds"])
        if not items:
            return [], None, None
        peak = max(items, key=lambda entry: (entry["level_cm"], entry["horizon_seconds"]))
        return items, peak["level_cm"], peak["horizon_seconds"]

    def _reconstruct_active_episode(
        self,
        device_id: str,
        *,
        exclude_event_id: int | None = None,
    ) -> dict[str, Any] | None:
        alert_state = self.get_state(f"alert_state:{device_id}", {})
        if not isinstance(alert_state, dict) or alert_state.get("alert_level") not in (1, 2):
            return None
        with self.connect() as conn:
            if exclude_event_id is not None:
                rows = conn.execute(
                    """
                    SELECT id, telemetry_id, device_id, event_type, alert_level, created_at
                    FROM alert_events
                    WHERE device_id = ?
                      AND id < ?
                      AND event_type IN ('escalation', 'sensor_overflow', 'surge_update', 'recovery')
                    ORDER BY id DESC LIMIT 50
                    """,
                    (device_id, exclude_event_id),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT id, telemetry_id, device_id, event_type, alert_level, created_at
                    FROM alert_events
                    WHERE device_id = ?
                      AND event_type IN ('escalation', 'sensor_overflow', 'surge_update', 'recovery')
                    ORDER BY id DESC LIMIT 50
                    """,
                    (device_id,),
                ).fetchall()
            if not rows:
                return None
            episode_rows: list[dict[str, Any]] = []
            for row in rows:
                item = dict(row)
                if item["event_type"] == "recovery" and int(item["alert_level"]) == 0:
                    break
                episode_rows.append(item)
            if not episode_rows:
                return None
            latest_row = episode_rows[0]
            first_row = episode_rows[-1]
            station = self.get_station_config(device_id) or {}
            water_level_cm: float | None = None
            rain_rate_mmh: float | None = None
            measured_at: str | None = None
            raw_forecasts: Any = None
            reason = "Cảnh báo ngập"
            alert_source = str(alert_state.get("alert_source") or "model")
            warning_cm = station.get("warning_level_cm")
            overflow_cm = station.get("overflow_level_cm")

            telemetry_id = latest_row.get("telemetry_id")
            if telemetry_id is not None:
                trace_row = conn.execute(
                    "SELECT trace_json FROM inference_runs WHERE telemetry_id = ?",
                    (telemetry_id,),
                ).fetchone()
                if trace_row and trace_row["trace_json"]:
                    trace = json.loads(trace_row["trace_json"])
                    raw_payload = trace.get("raw_payload") or {}
                    water_level_cm = raw_payload.get("water_level_cm")
                    rain_rate_mmh = raw_payload.get("rain_rate_mmh")
                    measured_at = trace.get("measurement_timestamp")
                    raw_forecasts = (trace.get("inference") or {}).get("forecasts")
                    reason = str(trace.get("reason") or reason)
                    alert_source = str(trace.get("alert_source") or alert_source)
                    trace_station = trace.get("station_config") or {}
                    warning_cm = trace_station.get("warning_level_cm", warning_cm)
                    overflow_cm = trace_station.get("overflow_level_cm", overflow_cm)
                else:
                    tel_row = conn.execute(
                        "SELECT timestamp, water_level_cm, rain_rate_mmh FROM telemetry WHERE id = ?",
                        (telemetry_id,),
                    ).fetchone()
                    if tel_row:
                        water_level_cm = tel_row["water_level_cm"]
                        rain_rate_mmh = tel_row["rain_rate_mmh"]
                        measured_at = tel_row["timestamp"]

        norm_forecasts, max_fc, max_h = self._normalize_episode_forecasts(raw_forecasts)
        level = int(latest_row["alert_level"])
        peak_level = max(int(r["alert_level"]) for r in episode_rows)
        return {
            "episode_id": f"ep-{device_id}-{int(first_row['id'])}",
            "device_id": device_id,
            "station_name": station.get("display_name") or device_id,
            "source_type": "simulated" if station.get("source_type") == "simulated" else "real",
            "status": "active",
            "event_id": int(latest_row["id"]),
            "first_event_id": int(first_row["id"]),
            "event_type": str(latest_row["event_type"]),
            "telemetry_id": latest_row.get("telemetry_id"),
            "alert_level": level,
            "peak_level": peak_level,
            "alert_label": self.ALERT_LEVEL_LABELS.get(level, "Cảnh báo"),
            "alert_source": alert_source,
            "reason": reason,
            "water_level_cm": round(float(water_level_cm), 2) if water_level_cm is not None else None,
            "rain_rate_mmh": round(float(rain_rate_mmh), 2) if rain_rate_mmh is not None else None,
            "forecasts": norm_forecasts,
            "max_forecast_cm": max_fc,
            "max_forecast_horizon_seconds": max_h,
            "warning_level_cm": round(float(warning_cm), 2) if warning_cm is not None else None,
            "overflow_level_cm": round(float(overflow_cm), 2) if overflow_cm is not None else None,
            "started_at": str(first_row["created_at"]),
            "updated_at": str(latest_row["created_at"]),
            "measured_at": measured_at,
            "ended_at": None,
            "closing_event_id": None,
            "event_count": len(episode_rows),
        }

    def get_active_alert_episode(self, device_id: str) -> dict[str, Any] | None:
        exists, value = self._get_state_with_presence(f"alert_episode:{device_id}")
        if exists:
            return value if isinstance(value, dict) and value.get("status") == "active" else None
        return self._reconstruct_active_episode(device_id)

    def list_active_alert_episodes(self, device_id: str | None = None) -> list[dict[str, Any]]:
        if device_id:
            ep = self.get_active_alert_episode(device_id)
            return [ep] if ep else []
        episodes: list[dict[str, Any]] = []
        for station in self.list_station_configs_with_last_seen():
            ep = self.get_active_alert_episode(str(station["device_id"]))
            if ep is not None:
                episodes.append(ep)
        episodes.sort(
            key=lambda item: (
                int(item.get("alert_level", 0)),
                str(item.get("updated_at") or ""),
                int(item.get("event_id", 0)),
            ),
            reverse=True,
        )
        return episodes

    def get_alert_episode_history(self, device_id: str | None = None, limit: int = 20) -> list[dict[str, Any]]:
        if device_id:
            items = self.get_state(f"alert_episode_history:{device_id}", [])
            return list(items[:limit]) if isinstance(items, list) else []
        collected: list[dict[str, Any]] = []
        for station in self.list_station_configs_with_last_seen():
            items = self.get_state(f"alert_episode_history:{station['device_id']}", [])
            if isinstance(items, list):
                collected.extend(items)
        collected.sort(
            key=lambda item: (
                str(item.get("ended_at") or item.get("updated_at") or ""),
                int(item.get("closing_event_id") or item.get("event_id") or 0),
            ),
            reverse=True,
        )
        return collected[:limit]

    def record_alert_episode_event(
        self,
        *,
        device_id: str,
        alert_id: int,
        telemetry_id: int | None,
        event_type: str,
        alert_level: int,
        alert_source: str,
        reason: str,
        created_at: str,
        measured_at: str | None,
        water_level_cm: float | None,
        rain_rate_mmh: float | None,
        forecasts: dict[int, float | None] | list[dict[str, Any]] | None,
        station: dict[str, Any],
    ) -> dict[str, Any] | None:
        if event_type not in self.FLOOD_EPISODE_EVENT_TYPES:
            return None
        episode_key = f"alert_episode:{device_id}"
        history_key = f"alert_episode_history:{device_id}"
        exists, stored = self._get_state_with_presence(episode_key)
        if exists:
            active = stored if isinstance(stored, dict) and stored.get("status") == "active" else None
        else:
            active = self._reconstruct_active_episode(device_id, exclude_event_id=alert_id)
        norm_forecasts, max_fc, max_h = self._normalize_episode_forecasts(forecasts)
        warning_cm = station.get("warning_level_cm")
        overflow_cm = station.get("overflow_level_cm")
        station_name = str(station.get("display_name") or "").strip() or device_id
        source_type = "simulated" if station.get("source_type") == "simulated" else "real"

        if event_type == "recovery" and int(alert_level) == 0:
            if not active:
                self.set_state(episode_key, None)
                return None
            if alert_id <= int(active.get("event_id", 0)):
                return None
            closed = {
                **active,
                "status": "closed",
                "ended_at": created_at,
                "closing_event_id": int(alert_id),
                "closing_telemetry_id": telemetry_id,
                "closing_measured_at": measured_at,
                "closing_water_level_cm": round(float(water_level_cm), 2) if water_level_cm is not None else None,
            }
            history = self.get_state(history_key, [])
            if not isinstance(history, list):
                history = []
            history = [closed, *[h for h in history if h.get("episode_id") != closed["episode_id"]] ][:50]
            self.set_state(history_key, history)
            self.set_state(episode_key, None)
            return {"action": "closed", "episode": closed}

        if int(alert_level) not in (1, 2):
            return None

        level = int(alert_level)
        snapshot_fields = {
            "device_id": device_id,
            "station_name": station_name,
            "source_type": source_type,
            "status": "active",
            "event_id": int(alert_id),
            "event_type": event_type,
            "telemetry_id": telemetry_id,
            "alert_level": level,
            "alert_label": self.ALERT_LEVEL_LABELS.get(level, "Cảnh báo"),
            "alert_source": alert_source,
            "reason": reason,
            "water_level_cm": round(float(water_level_cm), 2) if water_level_cm is not None else None,
            "rain_rate_mmh": round(float(rain_rate_mmh), 2) if rain_rate_mmh is not None else None,
            "forecasts": norm_forecasts,
            "max_forecast_cm": max_fc,
            "max_forecast_horizon_seconds": max_h,
            "warning_level_cm": round(float(warning_cm), 2) if warning_cm is not None else None,
            "overflow_level_cm": round(float(overflow_cm), 2) if overflow_cm is not None else None,
            "updated_at": created_at,
            "measured_at": measured_at,
            "ended_at": None,
            "closing_event_id": None,
        }

        if active is not None:
            if alert_id <= int(active.get("event_id", 0)):
                return None
            updated = {
                **active,
                **snapshot_fields,
                "episode_id": active["episode_id"],
                "first_event_id": int(active["first_event_id"]),
                "started_at": str(active["started_at"]),
                "peak_level": max(int(active.get("peak_level", level)), level),
                "event_count": int(active.get("event_count", 1)) + 1,
            }
            self.set_state(episode_key, updated)
            return {"action": "updated", "episode": updated}

        opened = {
            **snapshot_fields,
            "episode_id": f"ep-{device_id}-{int(alert_id)}",
            "first_event_id": int(alert_id),
            "started_at": created_at,
            "peak_level": level,
            "event_count": 1,
        }
        self.set_state(episode_key, opened)
        return {"action": "opened", "episode": opened}

    def save_inference_trace(self, telemetry_id: int, trace: dict[str, Any]) -> None:
        with self.connect() as conn:
            conn.execute(
                "INSERT INTO inference_runs(telemetry_id, trace_json, created_at) VALUES (?, ?, ?)",
                (telemetry_id, json.dumps(trace, ensure_ascii=False, allow_nan=False), utc_now().isoformat()),
            )

    def _attach_trace(self, item: dict[str, Any]) -> None:
        raw_trace = item.pop("trace_json", None)
        if raw_trace:
            trace = json.loads(raw_trace)
            item["inference"] = trace["inference"]
            item["alert_level"] = trace["alert_level"]
            item["alert_label"] = {0: "An toàn", 1: "Cảnh báo", 2: "Nguy hiểm"}.get(item["alert_level"])
            item["alert_source"] = trace["alert_source"]
            item["device_timestamp"] = trace["raw_payload"].get("timestamp")
            item["timestamp_source"] = trace["timestamp_source"]
            item["inference_trace"] = trace

    def set_state(self, key: str, value: Any) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO system_state(key, value_json, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at
                """,
                (key, json.dumps(value, ensure_ascii=False), utc_now().isoformat()),
            )

    def enqueue_alert(
        self,
        telemetry_id: int | None,
        device_id: str,
        event_key: str,
        event_type: str,
        alert_level: int,
        message: str,
        channels: tuple[str, ...] = ("telegram", "email"),
        created_at: str | None = None,
    ) -> int | None:
        now = created_at or utc_now().isoformat()
        with self.connect() as conn:
            inserted = conn.execute(
                """INSERT INTO alert_events
                (telemetry_id, device_id, event_key, event_type, alert_level, message, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(event_key) DO NOTHING RETURNING id""",
                (telemetry_id, device_id, event_key, event_type, alert_level, message, now),
            ).fetchone()
            if not inserted:
                return None
            alert_id = int(inserted["id"])
            for channel in channels:
                if self.telegram_only and channel != "telegram":
                    continue
                conn.execute(
                    """INSERT INTO delivery_attempts
                    (alert_event_id, channel, attempt_count, status, next_attempt_at)
                    VALUES (?, ?, 0, 'pending', ?)""",
                    (alert_id, channel, now),
                )
            return alert_id

    def claim_delivery(self) -> dict[str, Any] | None:
        now = utc_now()
        stamp = now.isoformat()
        cutoff = (now - timedelta(seconds=self.delivery_config.message_ttl_seconds)).isoformat()
        with self.connect() as conn:
            if self.pg:
                conn.execute("SELECT pg_advisory_xact_lock(724317)")
            else:
                conn.execute("BEGIN IMMEDIATE")
            conn.execute("""UPDATE delivery_attempts SET status='retry', claim_token=NULL, claimed_until=NULL
                WHERE status='sending' AND claimed_until <= ?""", (stamp,))
            conn.execute("""UPDATE delivery_attempts SET status='expired'
                WHERE status IN ('pending','retry') AND EXISTS (
                    SELECT 1 FROM alert_events a WHERE a.id=delivery_attempts.alert_event_id
                    AND (a.created_at < ? OR EXISTS (
                        SELECT 1 FROM alert_events b WHERE b.device_id=a.device_id AND b.id>a.id
                        AND ((a.event_type IN ('escalation','recovery','reminder','sensor_overflow','surge_update')
                              AND b.event_type IN ('escalation','recovery','reminder','sensor_overflow','surge_update'))
                          OR (a.event_type IN ('sensor_fault','sensor_recovery') AND b.event_type IN ('sensor_fault','sensor_recovery'))
                          OR (a.event_type IN ('device_offline','device_recovery') AND b.event_type IN ('device_offline','device_recovery'))))))""", (cutoff,))
            row = conn.execute("""SELECT d.*, a.message FROM delivery_attempts d
                JOIN alert_events a ON a.id=d.alert_event_id
                WHERE d.status IN ('pending','retry') AND d.next_attempt_at <= ?
                ORDER BY CASE d.channel WHEN 'telegram' THEN 0 ELSE 1 END, d.id LIMIT 1""", (stamp,)).fetchone()
            if row is None:
                return None
            token = uuid.uuid4().hex
            until = (now + timedelta(seconds=self.delivery_config.claim_seconds)).isoformat()
            conn.execute("UPDATE delivery_attempts SET status='sending', claim_token=?, claimed_until=? WHERE id=?",
                         (token, until, row["id"]))
            return {**dict(row), "claim_token": token}

    def disable_delivery(self, delivery_id: int, claim_token: str):
        with self.connect() as conn:
            conn.execute("UPDATE delivery_attempts SET status='disabled', last_error='channel_not_configured' WHERE id=? AND claim_token=?",
                         (delivery_id, claim_token))

    def update_delivery(self, delivery_id: int, ok: bool, error: str = "", claim_token: str | None = None) -> None:
        delays = self.delivery_config.retry_seconds
        now = utc_now()
        with self.connect() as conn:
            row = conn.execute(
                "SELECT attempt_count, claim_token FROM delivery_attempts WHERE id = ?", (delivery_id,)
            ).fetchone()
            if row is None:
                return
            if claim_token is not None and row["claim_token"] != claim_token:
                return
            attempt_count = int(row["attempt_count"]) + 1
            if ok:
                conn.execute(
                    """UPDATE delivery_attempts SET attempt_count=?, status='sent', sent_at=?, last_error=NULL
                    WHERE id=?""",
                    (attempt_count, now.isoformat(), delivery_id),
                )
                return
            if attempt_count > len(delays):
                status = "failed"
                next_at = now
            else:
                status = "retry"
                next_at = now + timedelta(seconds=delays[attempt_count - 1])
            conn.execute(
                """UPDATE delivery_attempts
                SET attempt_count=?, status=?, next_attempt_at=?, last_error=? WHERE id=?""",
                (attempt_count, status, next_at.isoformat(), error[:500], delivery_id),
            )

    def counts(self) -> dict[str, int]:
        with self.connect() as conn:
            telemetry = conn.execute("SELECT COUNT(*) AS n FROM telemetry").fetchone()["n"]
            pending = conn.execute(
                "SELECT COUNT(*) AS n FROM delivery_attempts WHERE status IN ('pending', 'retry')"
            ).fetchone()["n"]
        return {"telemetry": int(telemetry), "pending_deliveries": int(pending)}

    def station_last_seen(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT c.device_id, MAX(t.server_timestamp) AS last_seen_at
                FROM station_configs c
                LEFT JOIN telemetry t ON t.device_id = c.device_id
                GROUP BY c.device_id
                ORDER BY MAX(t.server_timestamp) IS NULL, last_seen_at DESC, c.device_id ASC
                """
            ).fetchall()
        return [dict(row) for row in rows]

    def delivery_latency(self) -> dict[str, float | int | None]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT a.created_at, d.sent_at, d.channel, t.timestamp AS measurement_timestamp, t.quality_flags
                FROM delivery_attempts d
                JOIN alert_events a ON a.id = d.alert_event_id
                LEFT JOIN telemetry t ON t.id = a.telemetry_id
                WHERE d.status = 'sent' AND d.sent_at IS NOT NULL ORDER BY d.sent_at DESC LIMIT 1000
                """
            ).fetchall()
            total = conn.execute("SELECT COUNT(*) AS n FROM delivery_attempts WHERE status='sent'").fetchone()["n"]
        values = sorted(
            max(0.0, (datetime.fromisoformat(row["sent_at"]) - datetime.fromisoformat(row["created_at"])).total_seconds())
            for row in rows
        )
        if not values:
            return {"sent_count": 0, "p95_seconds": None}
        index = max(0, int(len(values) * 0.95 + 0.999999) - 1)
        channels = {}
        for channel in {row["channel"] for row in rows}:
            observed = sorted(max(0, (datetime.fromisoformat(row["sent_at"]) - datetime.fromisoformat(row["measurement_timestamp"])).total_seconds())
                              for row in rows if row["channel"] == channel and row["measurement_timestamp"]
                              and "clock_invalid" not in row["quality_flags"])
            channels[channel] = {"measured_sent_count": len(observed),
                "measurement_to_provider_p95_seconds": round(observed[max(0, __import__('math').ceil(len(observed) * .95) - 1)], 3) if observed else None}
        return {"sent_count": total, "sample_size": len(values), "p95_seconds": round(values[index], 3), "channels": channels}

    def experiment_rows(self, device_id: str | None = None) -> list[dict[str, Any]]:
        sql = """
            SELECT experiment_id, scenario, device_id, boot_id, sequence_no, server_timestamp,
                   schema_version, timestamp, sample_interval_ms, sample_age_ms,
                   rain_interval_mm, rain_rate_mmh, water_level_cm,
                   quality_flags, quality_status
            FROM telemetry WHERE experiment_id <> 'unassigned'
        """
        params: tuple[Any, ...] = ()
        if device_id:
            sql += " AND device_id = ?"
            params = (device_id,)
        sql += " ORDER BY timestamp ASC, sequence_no ASC"
        with self.connect() as conn:
            rows = conn.execute(sql, params).fetchall()
        return [dict(row) for row in rows]

    @staticmethod
    def _mask_secret(value: str | None) -> str | None:
        raw = (value or "").strip()
        if not raw:
            return None
        if len(raw) <= 8:
            return "•" * len(raw)
        return f"{raw[:4]}•••{raw[-4:]}"

    def get_notification_channel(self, channel: str) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT channel, enabled, config_json, updated_at FROM notification_channels WHERE channel = ?",
                (channel,),
            ).fetchone()
        if row is None:
            return None
        try:
            config = json.loads(row["config_json"]) if row["config_json"] else {}
        except json.JSONDecodeError:
            config = {}
        return {
            "channel": row["channel"],
            "enabled": bool(row["enabled"]),
            "config": config if isinstance(config, dict) else {},
            "updated_at": row["updated_at"],
        }

    def upsert_notification_channel(
        self,
        channel: str,
        *,
        enabled: bool,
        config: dict[str, Any],
    ) -> dict[str, Any]:
        now = utc_now().isoformat()
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO notification_channels (channel, enabled, config_json, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(channel) DO UPDATE SET
                    enabled = excluded.enabled,
                    config_json = excluded.config_json,
                    updated_at = excluded.updated_at
                """,
                (channel, int(bool(enabled)), json.dumps(config, ensure_ascii=False), now),
            )
        saved = self.get_notification_channel(channel)
        assert saved is not None
        return saved

    def get_effective_telegram_config(self) -> dict[str, Any]:
        row = self.get_notification_channel("telegram")
        env_token = os.getenv("MINI_FLOOD_TELEGRAM_TOKEN", "").strip()
        env_chat_id = os.getenv("MINI_FLOOD_TELEGRAM_CHAT_ID", "").strip()
        if row is not None:
            cfg = row["config"]
            db_token = str(cfg.get("bot_token") or "").strip()
            db_chat_id = str(cfg.get("chat_id") or "").strip()
            token = db_token or env_token
            chat_id = db_chat_id or env_chat_id
            source = "db" if (db_token or db_chat_id) else ("env" if (env_token or env_chat_id) else "none")
            return {
                "enabled": row["enabled"],
                "bot_token": token,
                "chat_id": chat_id,
                "source": source,
                "updated_at": row["updated_at"],
            }
        source = "env" if (env_token or env_chat_id) else "none"
        return {
            "enabled": True,
            "bot_token": env_token,
            "chat_id": env_chat_id,
            "source": source,
            "updated_at": None,
        }

    def get_effective_email_config(self) -> dict[str, Any]:
        if self.telegram_only:
            return dict(enabled=False, smtp_host="", smtp_port=587, smtp_username="", smtp_password="",
                        email_to="", email_from="", source="none", updated_at=None)
        row = self.get_notification_channel("email")
        env_host = os.getenv("MINI_FLOOD_SMTP_HOST", "").strip()
        env_port = int(os.getenv("MINI_FLOOD_SMTP_PORT", "587"))
        env_username = os.getenv("MINI_FLOOD_SMTP_USERNAME", "").strip()
        env_password = os.getenv("MINI_FLOOD_SMTP_PASSWORD", "")
        env_to = os.getenv("MINI_FLOOD_EMAIL_TO", "").strip()
        env_from = os.getenv("MINI_FLOOD_EMAIL_FROM", env_username).strip()

        if row is not None:
            cfg = row["config"]
            db_host = str(cfg.get("smtp_host") or "").strip()
            db_port = int(cfg.get("smtp_port") or env_port)
            db_username = str(cfg.get("smtp_username") or "").strip()
            db_password = str(cfg.get("smtp_password") or "")
            db_to = str(cfg.get("email_to") or "").strip()
            db_from = str(cfg.get("email_from") or "").strip()

            host = db_host or env_host
            username = db_username or env_username
            password = db_password or env_password
            email_to = db_to or env_to
            email_from = db_from or env_from or username
            has_db = bool(db_host or db_username or db_password or db_to or db_from)
            has_env = bool(env_host or env_to)
            source = "db" if has_db else ("env" if has_env else "none")
            return {
                "enabled": row["enabled"],
                "smtp_host": host,
                "smtp_port": db_port,
                "smtp_username": username,
                "smtp_password": password,
                "email_from": email_from,
                "email_to": email_to,
                "source": source,
                "updated_at": row["updated_at"],
            }

        source = "env" if (env_host or env_to) else "none"
        return {
            "enabled": True,
            "smtp_host": env_host,
            "smtp_port": env_port,
            "smtp_username": env_username,
            "smtp_password": env_password,
            "email_from": env_from,
            "email_to": env_to,
            "source": source,
            "updated_at": None,
        }

    def get_public_notification_settings(self) -> dict[str, Any]:
        tg = self.get_effective_telegram_config()
        em = self.get_effective_email_config()
        return {
            "telegram": {
                "enabled": bool(tg["enabled"]),
                "token_configured": bool(tg["bot_token"]),
                "token_masked": self._mask_secret(tg["bot_token"]),
                "chat_id": tg["chat_id"],
                "source": tg["source"],
                "updated_at": tg["updated_at"],
            },
            "email": {
                "enabled": bool(em["enabled"]),
                "smtp_host": em["smtp_host"],
                "smtp_port": int(em["smtp_port"]),
                "smtp_username": em["smtp_username"],
                "password_configured": bool(em["smtp_password"]),
                "email_from": em["email_from"],
                "email_to": em["email_to"],
                "source": em["source"],
                "updated_at": em["updated_at"],
            },
        }

    def update_notification_settings(
        self,
        *,
        telegram_enabled: bool,
        telegram_bot_token: str | None = None,
        clear_telegram_token: bool = False,
        telegram_chat_id: str | None = None,
        email_enabled: bool | None = None,
        smtp_host: str | None = None,
        smtp_port: int | None = None,
        smtp_username: str | None = None,
        smtp_password: str | None = None,
        clear_smtp_password: bool = False,
        email_from: str | None = None,
        email_to: str | None = None,
    ) -> dict[str, Any]:
        existing_tg = self.get_notification_channel("telegram")
        tg_cfg = dict(existing_tg["config"]) if existing_tg else {}
        if clear_telegram_token:
            tg_cfg["bot_token"] = ""
        elif telegram_bot_token is not None and telegram_bot_token.strip():
            tg_cfg["bot_token"] = telegram_bot_token.strip()
        if telegram_chat_id is not None:
            tg_cfg["chat_id"] = telegram_chat_id.strip()
        self.upsert_notification_channel(
            "telegram",
            enabled=telegram_enabled,
            config=tg_cfg,
        )

        if any(
            v is not None
            for v in (
                email_enabled,
                smtp_host,
                smtp_port,
                smtp_username,
                smtp_password,
                email_from,
                email_to,
            )
        ) or clear_smtp_password:
            existing_em = self.get_notification_channel("email")
            em_cfg = dict(existing_em["config"]) if existing_em else {}
            if smtp_host is not None:
                em_cfg["smtp_host"] = smtp_host.strip()
            if smtp_port is not None:
                em_cfg["smtp_port"] = int(smtp_port)
            if smtp_username is not None:
                em_cfg["smtp_username"] = smtp_username.strip()
            if clear_smtp_password:
                em_cfg["smtp_password"] = ""
            elif smtp_password is not None and smtp_password != "":
                em_cfg["smtp_password"] = smtp_password
            if email_from is not None:
                em_cfg["email_from"] = email_from.strip()
            if email_to is not None:
                em_cfg["email_to"] = email_to.strip()
            self.upsert_notification_channel(
                "email",
                enabled=bool(email_enabled) if email_enabled is not None else (existing_em["enabled"] if existing_em else True),
                config=em_cfg,
            )

        return self.get_public_notification_settings()

    PASSWORD_HASH_ITERATIONS = 120_000
    SESSION_TTL_HOURS = 24 * 7

    @classmethod
    def _hash_password(cls, password: str, salt_hex: str | None = None) -> tuple[str, str]:
        salt = salt_hex or secrets.token_hex(16)
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt),
            cls.PASSWORD_HASH_ITERATIONS,
        )
        return salt, dk.hex()

    @classmethod
    def _verify_password(cls, password: str, salt_hex: str, expected_hash: str) -> bool:
        _, actual = cls._hash_password(password, salt_hex)
        return hmac.compare_digest(actual, expected_hash)

    @staticmethod
    def _count_admins(conn: sqlite3.Connection) -> int:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").fetchone()
        return int(row["cnt"]) if row else 0

    def _ensure_default_admin(self) -> None:
        with self.connect() as conn:
            if self._count_admins(conn) > 0:
                return
            default_user = os.getenv("MINI_FLOOD_ADMIN_USER", "admin").strip() or "admin"
            default_pass = os.getenv("MINI_FLOOD_ADMIN_PASSWORD", "admin123")
            salt, pw_hash = self._hash_password(default_pass)
            conn.execute(
                """
                INSERT INTO users (
                    username, display_name, role, password_salt, password_hash, created_at
                ) VALUES (?, ?, 'admin', ?, ?, ?) ON CONFLICT(username) DO NOTHING
                """,
                (default_user, "Quản trị viên", salt, pw_hash, utc_now().isoformat()),
            )

    def authenticate_user(self, username: str, password: str) -> dict[str, Any] | None:
        normalized = username.strip().lower()
        if not normalized or not password:
            return None
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT id, username, display_name, role, password_salt, password_hash, created_at
                FROM users
                WHERE lower(username) = ?
                """,
                (normalized,),
            ).fetchone()
        if row is None:
            return None
        if not self._verify_password(password, row["password_salt"], row["password_hash"]):
            return None
        return {
            "id": int(row["id"]),
            "username": row["username"],
            "display_name": row["display_name"],
            "role": row["role"],
            "created_at": row["created_at"],
        }

    def create_user(
        self,
        *,
        username: str,
        password: str,
        display_name: str,
        role: str = "user",
    ) -> dict[str, Any]:
        clean_username = username.strip()
        clean_name = display_name.strip() or clean_username
        clean_role = "admin" if role == "admin" else "user"
        salt, pw_hash = self._hash_password(password)
        now_iso = utc_now().isoformat()
        with self.connect() as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE lower(username) = ?",
                (clean_username.lower(),),
            ).fetchone()
            if existing is not None:
                raise ValueError("Tên đăng nhập đã tồn tại")
            cur = conn.execute(
                """
                INSERT INTO users (
                    username, display_name, role, password_salt, password_hash, created_at
                ) VALUES (?, ?, ?, ?, ?, ?) RETURNING id
                """,
                (clean_username, clean_name, clean_role, salt, pw_hash, now_iso),
            )
            user_id = int(cur.fetchone()["id"])
        return {
            "id": user_id,
            "username": clean_username,
            "display_name": clean_name,
            "role": clean_role,
            "created_at": now_iso,
        }

    def list_users(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT id, username, display_name, role, created_at
                FROM users
                ORDER BY id ASC
                """
            ).fetchall()
        return [dict(r) for r in rows]

    def update_user(
        self,
        user_id: int,
        *,
        display_name: str | None = None,
        role: str | None = None,
        password: str | None = None,
    ) -> dict[str, Any]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            if row is None:
                raise KeyError("Không tìm thấy tài khoản")

            new_name = (
                display_name.strip() or row["username"]
                if display_name is not None
                else row["display_name"]
            )
            new_role = (
                ("admin" if role == "admin" else "user")
                if role is not None
                else row["role"]
            )

            if row["role"] == "admin" and new_role != "admin" and self._count_admins(conn) <= 1:
                raise ValueError("Không thể hạ quyền quản trị viên duy nhất của hệ thống")

            if password is not None and password != "":
                salt, pw_hash = self._hash_password(password)
                conn.execute(
                    """
                    UPDATE users
                    SET display_name = ?, role = ?, password_salt = ?, password_hash = ?
                    WHERE id = ?
                    """,
                    (new_name, new_role, salt, pw_hash, user_id),
                )
            else:
                conn.execute(
                    """
                    UPDATE users
                    SET display_name = ?, role = ?
                    WHERE id = ?
                    """,
                    (new_name, new_role, user_id),
                )

            updated = conn.execute(
                "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        return dict(updated)

    def delete_user(self, user_id: int, *, acting_user_id: int | None = None) -> None:
        if acting_user_id is not None and user_id == acting_user_id:
            raise ValueError("Không thể tự xoá tài khoản đang đăng nhập")
        with self.connect() as conn:
            row = conn.execute(
                "SELECT id, role FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            if row is None:
                raise KeyError("Không tìm thấy tài khoản")
            if row["role"] == "admin" and self._count_admins(conn) <= 1:
                raise ValueError("Không thể xoá quản trị viên duy nhất của hệ thống")
            conn.execute("DELETE FROM auth_sessions WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM users WHERE id = ?", (user_id,))

    def create_auth_session(self, user_id: int, ttl_hours: int = SESSION_TTL_HOURS) -> str:
        token = secrets.token_urlsafe(32)
        now = utc_now()
        expires = now + timedelta(hours=ttl_hours)
        with self.connect() as conn:
            conn.execute(
                "DELETE FROM auth_sessions WHERE expires_at <= ?",
                (now.isoformat(),),
            )
            conn.execute(
                """
                INSERT INTO auth_sessions (token, user_id, created_at, expires_at)
                VALUES (?, ?, ?, ?)
                """,
                (token, user_id, now.isoformat(), expires.isoformat()),
            )
        return token

    def get_session_user(self, token: str | None) -> dict[str, Any] | None:
        if not token:
            return None
        now_iso = utc_now().isoformat()
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT u.id, u.username, u.display_name, u.role, u.created_at
                FROM auth_sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ? AND s.expires_at > ?
                """,
                (token.strip(), now_iso),
            ).fetchone()
        return dict(row) if row is not None else None

    def delete_auth_session(self, token: str | None) -> None:
        if not token:
            return
        with self.connect() as conn:
            conn.execute("DELETE FROM auth_sessions WHERE token = ?", (token.strip(),))
