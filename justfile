# Mini Flood AI — Lệnh chạy rút gọn đa nền tảng (Python + React + ESP32)

set dotenv-load := true
set windows-shell := ["powershell.exe", "-NoLogo", "-Command"]

python := if os_family() == "windows" {
    if path_exists(".venv/Scripts/python.exe") == "true" { ".venv/Scripts/python.exe" } else { "python" }
} else {
    if path_exists(".venv/bin/python") == "true" { ".venv/bin/python" } else { "python3" }
}
npm := if os_family() == "windows" { "npm.cmd" } else { "npm" }

export MINI_FLOOD_MODE := env("MINI_FLOOD_MODE", "demo")
export MINI_FLOOD_AI_CONFIG := env("MINI_FLOOD_AI_CONFIG", "config/ai.demo.json")
export MINI_FLOOD_MODEL_DIR := env("MINI_FLOOD_MODEL_DIR", "models/current")
export MINI_FLOOD_DB := env("MINI_FLOOD_DB", "mini_flood.sqlite3")
export MINI_FLOOD_DEFAULT_DEVICE_ID := env("MINI_FLOOD_DEFAULT_DEVICE_ID", "mini-flood-station-01")
export MINI_FLOOD_DEVICE_KEY := env("MINI_FLOOD_DEVICE_KEY", "mini-flood-device-key")
export MINI_FLOOD_DASHBOARD_KEY := env("MINI_FLOOD_DASHBOARD_KEY", "mini-flood-dashboard-key")
export MINI_FLOOD_DASHBOARD_PUBLIC_READ := env("MINI_FLOOD_DASHBOARD_PUBLIC_READ", "1")
export MINI_FLOOD_NOTIFICATION_WORKER := env("MINI_FLOOD_NOTIFICATION_WORKER", "0")
export MINI_FLOOD_MDNS_ENABLED := env("MINI_FLOOD_MDNS_ENABLED", "0")

[private]
default:
    @"{{just_executable()}}" --list --unsorted

# 1. Cài đặt toàn bộ thư viện (Python + React UI)
[unix]
setup:
    if command -v uv >/dev/null 2>&1; then uv pip install --python "{{python}}" -r requirements-dev.txt; else "{{python}}" -m pip install -r requirements-dev.txt; fi
    cd frontend && {{npm}} install

[windows]
setup:
    if (Get-Command uv -ErrorAction SilentlyContinue) { uv pip install --python "{{python}}" -r requirements-dev.txt } else { & "{{python}}" -m pip install -r requirements-dev.txt }
    Set-Location frontend; {{npm}} install

# 2. Build giao diện & chạy toàn bộ hệ thống (API + Web UI tại http://localhost:8000)
run port="8000": _build-ui
    {{python}} -m uvicorn mini_flood_api:app --host 0.0.0.0 --port {{port}}

# 3. Chạy nhanh server (bỏ qua bước build lại UI, tự reload khi sửa Python)
dev port="8000":
    {{python}} -m uvicorn mini_flood_api:app --reload --host 0.0.0.0 --port {{port}}

# 4. Kiểm thử toàn bộ Backend (Pytest) + Frontend (TypeScript & Vitest)
test:
    {{npm}} --prefix frontend run typecheck
    {{npm}} --prefix frontend test
    {{python}} -m pytest tests/test_dashboard_api_auth.py tests/test_mini_flood_api.py tests/test_realtime_stream.py -q

# 5. Bắn dữ liệu IoT giả lập vào server để test cảnh báo
sim *args:
    {{python}} simulate_iot_alert_thresholds.py --device-id "{{MINI_FLOOD_DEFAULT_DEVICE_ID}}" --device-key "{{MINI_FLOOD_DEVICE_KEY}}" {{args}}

# 6. Biên dịch (hoặc nạp nếu truyền cổng, vd: `just esp COM6`) firmware ESP32
[working-directory: 'EPS32_PROJECT']
esp port="":
    {{ if port == "" { "pio run -e real_hardware" } else { "pio run -e real_hardware -t upload --upload-port " + port } }}

[private]
[working-directory: 'frontend']
_build-ui:
    {{npm}} run build
