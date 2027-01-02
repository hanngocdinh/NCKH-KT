# Runbook — AI runtime

1. Cài requirements.txt bằng Python >=3.11.
2. Đặt mode/config/model/key/DB theo README hoặc .env.demo.example.
3. Chạy BE và xác nhận health model_ready=true.
4. Chạy dashboard với cùng key/device/API URL.
5. Cấu hình trạm rồi gửi telemetry từ IoT hoặc HTTP.

Chi tiết và lệnh: [RUNTIME_GUIDE.md](docs/RUNTIME_GUIDE.md).

Runtime không có lệnh training hoặc simulator. Bundle được nạp từ models/current.
Model lỗi không có dự báo thay thế. Code training và kết quả trước đây được lưu local ở archive/ai_training.

Phần cứng chưa sửa trong đợt này. Tài liệu IoT được giữ tại [EPS32_PROJECT/README.md](EPS32_PROJECT/README.md).

## PostgreSQL trên Supabase

Ứng dụng bắt buộc cấu hình `MINI_FLOOD_DATABASE_URL` (PostgreSQL/Supabase) và `MINI_FLOOD_ADMIN_PASSWORD` khi khởi động; không còn tự fallback sang SQLite ở runtime (SQLite chỉ dùng nội bộ trong bộ test tự động `pytest`). Dùng biến môi trường riêng cho từng dịch vụ. Không đặt URL thật trong Git hay biến VITE. Không tự nhập dữ liệu mô phỏng local lên trạm thật.

Với dự án Supabase trống, tạo schema một lần bằng tài khoản chủ sở hữu qua TLS. Chạy đoạn sau trong Python tại thư mục dự án. Cất mật khẩu tài khoản ứng dụng trong trình quản lý bí mật.

```python
from getpass import getpass
import psycopg
from mini_flood.db import SCHEMA
from mini_flood.postgres import provision, create_app_role

with psycopg.connect(getpass("Owner DSN "), sslmode="verify-full",
                     sslrootcert="config/supabase-ca.crt") as conn:
    provision(conn, SCHEMA)
    create_app_role(conn, getpass("New mini_flood_app password "))
```

Dùng Session pooler cổng 5432 với user `mini_flood_app.PROJECT_REF` như mẫu trong .env.demo.example. Đặt `MINI_FLOOD_ADMIN_PASSWORD` trước khi khởi động lần đầu. Chứng chỉ gốc công khai lấy từ [Supabase](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt). Các bảng ở schema riêng mini_flood, không thêm vào danh sách exposed schemas. Nếu kết nối lỗi, sửa kết nối trước khi khởi động lại để tránh chia dữ liệu sang SQLite.

Xác nhận `GET /api/v2/health` trả về `storage=postgresql`, `notification_worker=true`. Kiểm tra lịch sử ở Cài đặt thông báo bằng tài khoản quản trị. P95 tính trên tối đa 1.000 lượt gửi thành công gần nhất. Theo dõi dung lượng telemetry và inference_runs trên Supabase.

Trên Render Free đặt `MINI_FLOOD_SMTP_BLOCKED=1` để chỉ gửi Telegram. Khi Render ngủ, dữ liệu đã lưu vẫn còn nhưng worker tạm ngừng. Kiểm tra Telegram trực tiếp không phản ánh trạng thái hàng đợi.

## Kiểm thử cảnh báo và lịch kiểm tra Render

- Chạy `python -m pytest -q tests/test_telegram_scenarios.py` để kiểm tra 15 chuyển trạng thái với SQLite tạm và kênh Telegram giả lập. Thời gian và dự báo được điều khiển trong test. CI chạy các test này trước khi build image và không gửi tin thật.
- Supabase Cron có job `mini-flood-render-health` chạy ở phút 03, 13, 23, 33, 43, 53 mỗi giờ. Job gọi GET `https://mini-flood-latest.onrender.com/api/v2/health` bằng pg_net với timeout 60 giây. Xem trạng thái lịch ở Cron → Jobs. Để xác minh HTTP khi kiểm tra thủ công, chạy `select net.http_get(url := 'https://mini-flood-latest.onrender.com/api/v2/health', timeout_milliseconds := 60000)` rồi tra ID trả về trong `net._http_response` ở giao dịch tiếp theo.
- Workflow Keep Render Alive dự phòng chạy lệch 5 phút so với Supabase, thử lại khi HTTP 502 và kiểm tra PostgreSQL cùng cờ worker. GitHub có thể trì hoãn lượt chạy theo lịch. Các lần ping không đảm bảo thời gian hoạt động liên tục khi dịch vụ hết hạn mức hoặc đang triển khai.
- Sau khi đẩy image từ main, workflow dùng `RENDER_DEPLOY_HOOK` nếu đã đặt trong GitHub Actions secrets để yêu cầu triển khai tag SHA vừa build. Khi không có secret này, cần deploy theo SHA trên Render. Không đưa API key quản trị Render vào repo.

## Hạ cảnh báo ở chế độ demo

Mặc định demo giữ 15 giây mỗi cấp, nhắc đỏ sau 60 giây, báo nước dâng thêm 3 cm sau ít nhất 15 giây. Trạm đã lưu dùng thời gian giữ trong cấu hình trạm. Với ngưỡng 30/40 cm và biên 2 cm, cả số đo và dự báo phải dưới 38 cm để hạ đỏ và dưới 28 cm để hạ vàng. Khi chạm lại mốc hoặc thiếu dự báo đầy đủ, bộ đếm bị hủy. Gói cũ không thay trạng thái trực tiếp. Dashboard lấy thời điểm bắt đầu từ backend. Hết giờ vẫn phải có mẫu mới xác nhận. Nếu nước xuống thẳng dưới 28 cm, chu kỳ thứ hai bắt đầu từ mẫu tiếp theo sau khi hạ đỏ xuống vàng.
