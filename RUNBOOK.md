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

Ứng dụng ưu tiên `MINI_FLOOD_DATABASE_URL` khi có biến này. Nếu không cấu hình, ứng dụng dùng SQLite tại `MINI_FLOOD_DB`. Dùng biến môi trường riêng cho từng dịch vụ. Không đặt URL thật trong Git hay biến VITE. Trước khi chuyển nguồn dữ liệu, sao lưu DB cũ. Không tự nhập dữ liệu mô phỏng local lên trạm thật.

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
