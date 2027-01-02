"""FastAPI nhận dữ liệu ESP32 cho dự báo mực nước theo horizon cấu hình.

Chạy:
    uvicorn mini_flood_api:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import asyncio
import csv
import io
import json
import logging
import re
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse

from mini_flood import MiniFloodService, MiniFloodSettings
from mini_flood.db import utc_now
from mini_flood.mdns_advertiser import MdnsAdvertiser
from mini_flood.notifications import check_telegram_connection
from mini_flood.schemas import (
    CreateUserRequest,
    ExperimentStart,
    LoginRequest,
    NotificationSettingsUpdate,
    StationConfigUpdate,
    StationLocationUpdate,
    StationRenameRequest,
    TelegramPingRequest,
    TelemetryPayload,
    TelemetryResponse,
    UpdateUserRequest,
)
from mini_flood.service import StationNotConfiguredError


def create_app(
    settings: MiniFloodSettings | None = None,
    *,
    frontend_dist: Path | None = None,
) -> FastAPI:
    resolved = settings or MiniFloodSettings.from_env()
    service = MiniFloodService(resolved)
    stop_event = threading.Event()
    mdns = MdnsAdvertiser(
        hostname=resolved.mdns_hostname,
        port=resolved.mdns_port,
        enabled=resolved.mdns_enabled,
    )

    def delivery_loop() -> None:
        while not stop_event.wait(resolved.notification_poll_seconds or resolved.notifications.poll_seconds):
            try:
                service.alerts.check_device_liveness(resolved.ai.data.offline_timeout_seconds)
                service.delivery_worker.process_due()
            except Exception:
                logging.getLogger(__name__).exception("Notification worker iteration failed")

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        worker: threading.Thread | None = None
        mdns_stop_event = threading.Event()
        mdns_thread: threading.Thread | None = None
        # mDNS la tien ich discovery, khong duoc chan FastAPI khoi dong neu
        # Windows Firewall/multicast dang loi.
        if resolved.mdns_enabled:
            mdns_thread = threading.Thread(
                target=mdns.run,
                args=(mdns_stop_event,),
                name="mini-flood-mdns",
                daemon=True,
            )
            mdns_thread.start()
        if resolved.notification_worker_enabled:
            worker = threading.Thread(target=delivery_loop, name="mini-flood-alert-worker", daemon=True)
            worker.start()
        yield
        stop_event.set()
        if worker:
            worker.join(timeout=2)
        if service.db.pg:
            service.db.pg.pool.close()
        mdns_stop_event.set()
        if mdns_thread:
            # Registration/unregistration may be stuck inside the third-party
            # zeroconf stack. The daemon thread must never hold API shutdown.
            await asyncio.to_thread(mdns_thread.join, 2)

    api = FastAPI(
        title="Water Level Monitoring API",
        version="3.0.0",
        description="Tiếp nhận dữ liệu cảm biến, dự báo mực nước và cung cấp thông tin cảnh báo.",
        lifespan=lifespan,
    )
    api.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Device-Key", "X-Dashboard-Key", "X-Auth-Token"],
    )
    api.state.service = service

    def authorize_device(device_key: str | None) -> None:
        if not device_key or device_key != resolved.device_api_key:
            raise HTTPException(status_code=401, detail="X-Device-Key không hợp lệ")

    def has_valid_dashboard_key(dashboard_key: str | None) -> bool:
        return bool(
            resolved.dashboard_api_key
            and dashboard_key
            and dashboard_key == resolved.dashboard_api_key
        )

    def has_valid_admin_token(auth_token: str | None) -> bool:
        user = service.db.get_session_user(auth_token)
        return bool(user and user.get("role") == "admin")

    def require_dashboard_write(
        x_device_key: str | None = Header(default=None, alias="X-Device-Key"),
        x_dashboard_key: str | None = Header(default=None, alias="X-Dashboard-Key"),
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> None:
        if (
            x_device_key == resolved.device_api_key
            or has_valid_dashboard_key(x_dashboard_key)
            or has_valid_admin_token(x_auth_token)
        ):
            return
        raise HTTPException(
            status_code=401,
            detail="Cần đăng nhập Quản trị viên hoặc khoá API hợp lệ",
        )

    def require_dashboard_read(
        x_device_key: str | None = Header(default=None, alias="X-Device-Key"),
        x_dashboard_key: str | None = Header(default=None, alias="X-Dashboard-Key"),
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> None:
        if resolved.dashboard_public_read:
            return
        require_dashboard_write(x_device_key, x_dashboard_key, x_auth_token)

    @api.get("/api/v2/ui/bootstrap")
    def ui_bootstrap() -> dict:
        return {
            "default_device_id": resolved.default_device_id,
            "runtime_mode": resolved.runtime_mode,
            "public_read": resolved.dashboard_public_read,
            "dashboard_key_configured": resolved.dashboard_api_key is not None,
            "dashboard_refresh_seconds": resolved.notifications.dashboard_refresh_seconds,
            "live_max_age_seconds": resolved.ai.data.live_max_age_seconds,
        }

    @api.get("/api/v2/health")
    def health() -> dict:
        return {
            "status": "ok",
            "simulation": resolved.runtime_mode == "demo",
            "runtime_mode": resolved.runtime_mode,
            "data_source": service.registry.data_source,
            "model_demo_approved": service.registry.demo_approved,
            "model_ready": service.registry.ready,
            "model_version": service.registry.version,
            "model_promoted": service.registry.promoted,
            "forecast_horizons_seconds": list(resolved.ai.horizons_seconds),
            "ai_config_hash": resolved.ai.config_hash,
            "model_errors": service.registry.errors,
            "selected_models": service.registry.selected_models,
            "database": service.db.counts(),
            "storage": "postgresql" if service.db.pg else "sqlite",
            "notification_worker": resolved.notification_worker_enabled,
            "notification_latency": service.db.delivery_latency(),
            "active_subscribers": service.broadcaster.subscriber_count,
        }

    @api.post("/api/v2/telemetry", response_model=TelemetryResponse)
    def telemetry(
        payload: TelemetryPayload,
        x_device_key: str | None = Header(default=None, alias="X-Device-Key"),
    ) -> dict:
        authorize_device(x_device_key)
        try:
            result = service.ingest(payload)
        except StationNotConfiguredError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        return result

    @api.get("/api/v2/stations", dependencies=[Depends(require_dashboard_read)])
    def stations() -> dict:
        return {"items": service.db.station_last_seen()}

    @api.get("/api/v2/map/stations", dependencies=[Depends(require_dashboard_read)])
    def map_stations() -> dict:
        return service.map_stations()

    @api.get("/api/v2/alerts/active", dependencies=[Depends(require_dashboard_read)])
    def active_alerts(device_id: str | None = None) -> dict:
        return {
            "server_timestamp": utc_now().isoformat(),
            "items": service.db.list_active_alert_episodes(device_id),
        }

    @api.get("/api/v2/alerts/episodes", dependencies=[Depends(require_dashboard_read)])
    def alert_episodes(
        device_id: str | None = None,
        limit: int = Query(default=20, ge=1, le=100),
    ) -> dict:
        return {
            "server_timestamp": utc_now().isoformat(),
            "active": service.db.list_active_alert_episodes(device_id),
            "history": service.db.get_alert_episode_history(device_id, limit),
        }

    @api.put(
        "/api/v2/stations/{device_id}/location",
        dependencies=[Depends(require_dashboard_write)],
    )
    def update_station_location(
        device_id: str,
        request: StationLocationUpdate,
    ) -> dict:
        if not re.fullmatch(r"[A-Za-z0-9_-]{3,64}", device_id):
            raise HTTPException(
                status_code=422,
                detail="Mã thiết bị IoT phải dài 3–64 ký tự và chỉ gồm chữ, số, '-' hoặc '_'",
            )
        return service.db.update_station_location(
            device_id,
            display_name=request.display_name,
            location_desc=request.location_desc,
            latitude=request.latitude,
            longitude=request.longitude,
            source_type=request.source_type,
            default_thresholds={
                "overflow_level_cm": resolved.default_overflow_level_cm,
                "warning_margin_cm": resolved.default_warning_margin_cm,
                "hysteresis_cm": resolved.default_hysteresis_cm,
                "recovery_hold_seconds": resolved.default_recovery_hold_seconds,
            },
        )

    @api.post(
        "/api/v2/stations/{device_id}/rename",
        dependencies=[Depends(require_dashboard_write)],
    )
    def rename_station_device(
        device_id: str,
        request: StationRenameRequest,
    ) -> dict:
        try:
            station = service.db.rename_station_device_id(
                device_id, request.new_device_id
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc).strip("'\"")) from exc
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        return {
            "old_device_id": device_id,
            "new_device_id": request.new_device_id,
            "station": station,
        }

    @api.get(
        "/api/v2/stations/{device_id}/snapshot",
        dependencies=[Depends(require_dashboard_read)],
    )
    def snapshot(device_id: str):
        return service.snapshot(device_id)

    @api.get(
        "/api/v2/stations/{device_id}/latest",
        dependencies=[Depends(require_dashboard_read)],
    )
    def latest(device_id: str) -> dict:
        row = service.db.latest(device_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Chưa có dữ liệu cho thiết bị")
        return row

    @api.get(
        "/api/v2/stations/{device_id}/history",
        dependencies=[Depends(require_dashboard_read)],
    )
    def history(
        device_id: str,
        limit: int = Query(default=200, ge=1, le=5000),
    ) -> dict:
        return {"device_id": device_id, "items": service.db.history(device_id, limit)}

    @api.get(
        "/api/v2/stations/{device_id}/config",
        dependencies=[Depends(require_dashboard_read)],
    )
    def station_config(device_id: str) -> dict:
        item = service.db.get_station_config(device_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Thiết bị chưa có cấu hình trạm")
        return item

    @api.put(
        "/api/v2/stations/{device_id}/config",
        dependencies=[Depends(require_dashboard_write)],
    )
    def update_station_config(
        device_id: str,
        request: StationConfigUpdate,
    ) -> dict:
        with service.db.atomic():
            item = service.db.upsert_station_config(device_id=device_id, **request.model_dump())
            state = service.db.get_state(f"alert_state:{device_id}", {})
            if state:
                state.update(recovery_started_at=None, recovery_from_level=None)
                service.db.set_state(f"alert_state:{device_id}", state)
                snapshot = service.db.get_state(f"snapshot:{device_id}", {})
                if snapshot:
                    snapshot["alert_state"] = state
                    for key in ("current_inference", "current_measurement", "last_received", "last_successful_inference"):
                        if snapshot.get(key):
                            snapshot[key]["recovery"] = None
                    service.db.set_state(f"snapshot:{device_id}", snapshot)
        return item

    @api.get(
        "/api/v2/notifications/config",
        dependencies=[Depends(require_dashboard_write)],
    )
    def get_notification_config() -> dict:
        return service.db.get_public_notification_settings()

    @api.put(
        "/api/v2/notifications/config",
        dependencies=[Depends(require_dashboard_write)],
    )
    def update_notification_config(request: NotificationSettingsUpdate) -> dict:
        return service.db.update_notification_settings(**request.model_dump())

    @api.get("/api/v2/notifications/deliveries", dependencies=[Depends(require_dashboard_write)])
    def deliveries() -> dict:
        with service.db.connect() as conn:
            rows = conn.execute("""
                SELECT a.device_id, a.event_type, a.created_at, d.channel, d.status, d.attempt_count
                FROM delivery_attempts d JOIN alert_events a ON a.id=d.alert_event_id
                ORDER BY d.id DESC LIMIT 12
            """).fetchall()
        return {
            "worker": resolved.notification_worker_enabled,
            "telegram_only": service.db.telegram_only,
            "items": [dict(row) for row in rows],
        }

    @api.post(
        "/api/v2/notifications/telegram/ping",
        dependencies=[Depends(require_dashboard_write)],
    )
    def ping_telegram(request: TelegramPingRequest | None = None) -> dict:
        effective = service.db.get_effective_telegram_config()
        token = (request.bot_token if request and request.bot_token else effective["bot_token"]) or ""
        chat_id = (request.chat_id if request and request.chat_id else effective["chat_id"]) or ""
        ok, detail = check_telegram_connection(token=token, chat_id=chat_id)
        if not ok:
            raise HTTPException(status_code=400, detail=detail)
        return {"ok": True, "detail": detail}

    @api.post(
        "/api/v2/notifications/test",
        dependencies=[Depends(require_dashboard_write)],
    )
    def notification_test(device_id: str = "mini-flood-station-01") -> dict:
        alert_id = service.alerts.enqueue_test(device_id)
        return {"queued": alert_id is not None, "alert_id": alert_id, "deliveries_processed": 0}

    @api.post(
        "/api/v2/experiments/start",
        dependencies=[Depends(require_dashboard_write)],
    )
    def start_experiment(request: ExperimentStart) -> dict:
        state = request.model_dump()
        service.db.set_state(f"active_experiment:{request.device_id}", state)
        return {"active": True, **state}

    @api.post(
        "/api/v2/experiments/stop",
        dependencies=[Depends(require_dashboard_write)],
    )
    def stop_experiment(device_id: str = "mini-flood-station-01") -> dict:
        service.db.set_state(
            f"active_experiment:{device_id}",
            {"experiment_id": "unassigned", "scenario": None},
        )
        return {"active": False, "device_id": device_id}

    @api.get(
        "/api/v2/experiments/export.csv",
        dependencies=[Depends(require_dashboard_read)],
    )
    def export_experiments(device_id: str | None = None) -> StreamingResponse:
        rows = service.db.experiment_rows(device_id)
        buffer = io.StringIO()
        fields = [
            "experiment_id", "scenario", "device_id", "boot_id", "sequence_no", "server_timestamp",
            "schema_version", "timestamp", "sample_interval_ms", "sample_age_ms",
            "rain_interval_mm", "rain_rate_mmh", "water_level_cm", "quality_flags",
            "quality_status",
        ]
        writer = csv.DictWriter(buffer, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
        return StreamingResponse(
            iter([buffer.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=telemetry_experiments.csv"},
        )

    @api.post("/api/v2/auth/login")
    def auth_login(payload: LoginRequest) -> dict:
        """Đăng nhập tài khoản cơ bản và trả về phiên đăng nhập."""
        user = service.db.authenticate_user(payload.username, payload.password)
        if user is None:
            raise HTTPException(status_code=401, detail="Sai tên đăng nhập hoặc mật khẩu")
        token = service.db.create_auth_session(user["id"])
        return {"token": token, "user": user}

    @api.get("/api/v2/auth/me")
    def auth_me(
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> dict:
        """Kiểm tra phiên đăng nhập hiện tại."""
        user = service.db.get_session_user(x_auth_token)
        if user is None:
            raise HTTPException(status_code=401, detail="Chưa đăng nhập hoặc phiên đã hết hạn")
        return {"user": user}

    @api.post("/api/v2/auth/logout")
    def auth_logout(
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> dict:
        """Đăng xuất phiên hiện tại."""
        service.db.delete_auth_session(x_auth_token)
        return {"ok": True}

    def require_admin_session(x_auth_token: str | None) -> dict:
        user = service.db.get_session_user(x_auth_token)
        if user is None or user.get("role") != "admin":
            raise HTTPException(
                status_code=403,
                detail="Chỉ quản trị viên (Admin) mới có quyền quản lý tài khoản",
            )
        return user

    @api.post("/api/v2/auth/users", status_code=201)
    def auth_create_user(
        payload: CreateUserRequest,
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> dict:
        """Tạo tài khoản mới (chỉ dành cho Admin đã đăng nhập)."""
        require_admin_session(x_auth_token)
        try:
            created = service.db.create_user(
                username=payload.username,
                password=payload.password,
                display_name=payload.display_name,
                role=payload.role,
            )
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        return {"user": created}

    @api.get("/api/v2/auth/users")
    def auth_list_users(
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> dict:
        """Danh sách tài khoản (chỉ dành cho Admin đã đăng nhập)."""
        require_admin_session(x_auth_token)
        return {"items": service.db.list_users()}

    @api.put("/api/v2/auth/users/{user_id}")
    def auth_update_user(
        user_id: int,
        payload: UpdateUserRequest,
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> dict:
        """Cập nhật tên hiển thị, vai trò hoặc mật khẩu tài khoản (Admin)."""
        require_admin_session(x_auth_token)
        try:
            updated = service.db.update_user(
                user_id,
                display_name=payload.display_name,
                role=payload.role,
                password=payload.password,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"user": updated}

    @api.delete("/api/v2/auth/users/{user_id}")
    def auth_delete_user(
        user_id: int,
        x_auth_token: str | None = Header(default=None, alias="X-Auth-Token"),
    ) -> dict:
        """Xoá tài khoản người dùng (Admin)."""
        admin = require_admin_session(x_auth_token)
        try:
            service.db.delete_user(user_id, acting_user_id=int(admin["id"]))
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return {"ok": True}

    @api.get("/api/v2/stream/sse")
    async def stream_sse(
        device_id: str | None = None,
    ) -> StreamingResponse:
        """Lắng nghe dữ liệu đo mực nước và lượng mưa thời gian thực qua Server-Sent Events (SSE)."""
        queue = await service.broadcaster.subscribe()

        async def event_generator():
            try:
                yield f"event: connected\ndata: {json.dumps({'status': 'connected', 'device_id': device_id}, ensure_ascii=False)}\n\n"
                while True:
                    event = await queue.get()
                    if device_id and event.get("device_id") != device_id:
                        continue
                    payload = json.dumps(event, ensure_ascii=False)
                    event_name = str(event.get("type") or "telemetry")
                    yield f"event: {event_name}\ndata: {payload}\n\n"
            except asyncio.CancelledError:
                pass
            finally:
                await service.broadcaster.unsubscribe(queue)

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
                "Access-Control-Allow-Origin": "*",
            },
        )

    @api.websocket("/api/v2/stream/ws")
    async def stream_ws(websocket: WebSocket, device_id: str | None = None):
        """Lắng nghe dữ liệu đo mực nước và lượng mưa thời gian thực qua WebSocket."""
        await websocket.accept()
        queue = await service.broadcaster.subscribe()
        try:
            await websocket.send_json({"type": "connected", "status": "ok", "device_id": device_id})
            while True:
                get_task = asyncio.create_task(queue.get())
                recv_task = asyncio.create_task(websocket.receive_text())
                done, pending = await asyncio.wait(
                    [get_task, recv_task],
                    return_when=asyncio.FIRST_COMPLETED,
                )
                for task in pending:
                    task.cancel()

                if get_task in done:
                    event = get_task.result()
                    if device_id is None or event.get("device_id") == device_id:
                        await websocket.send_json(event)
                if recv_task in done:
                    msg = recv_task.result()
                    if msg.strip().lower() == "ping":
                        await websocket.send_text("pong")
        except WebSocketDisconnect:
            pass
        except Exception:
            pass
        finally:
            await service.broadcaster.unsubscribe(queue)

    dist_dir = (
        frontend_dist or (Path(__file__).resolve().parent / "frontend" / "dist")
    ).resolve()

    @api.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        index_file = dist_dir / "index.html"
        if not index_file.is_file():
            raise HTTPException(status_code=404, detail="Not Found")
        if full_path:
            candidate = (dist_dir / full_path).resolve()
            if candidate.is_relative_to(dist_dir) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(index_file)

    return api


_default_app: FastAPI | None = None


def __getattr__(name: str) -> FastAPI:
    global _default_app
    if name == "app":
        if _default_app is None:
            _default_app = create_app()
        return _default_app
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
