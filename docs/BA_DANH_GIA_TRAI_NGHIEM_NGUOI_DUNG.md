# Đánh giá dashboard từ góc nhìn người theo dõi trạm

## Công việc người dùng cần hoàn thành

1. Biết trạm đang an toàn, cần theo dõi sát, hay cần xử lý ngay.
2. Biết thông tin đó dựa trên số đo lúc nào và còn đáng tin không.
3. Xem mực nước, mưa và diễn biến gần đây; chuyển sang trạm khác khi cần.
4. Khi có trục trặc, biết bước tiếp theo mà không phải hiểu API, AI hay WebSocket.

## Đã cải tiến trong đợt này

| Vấn đề quan sát | Thay đổi |
| --- | --- |
| Mẫu cuối đã cũ vẫn có thể hiện nhãn an toàn | Ưu tiên trạng thái “Dữ liệu đã cũ”, giải thích chưa thể xác nhận hiện tại |
| Trạng thái chỉ nêu kết quả hoặc thuật ngữ kỹ thuật | Thêm hướng dẫn hành động ngắn cho từng mức cảnh báo |
| Số đo và dự báo cũ trông như dữ liệu trực tiếp | Gắn nhãn “lần đo cuối”, ẩn dự báo cũ và không phát âm thanh cảnh báo từ mẫu cũ |
| WebSocket kết nối nhưng chưa có mẫu vẫn hiện như đang nhận dữ liệu | Phân biệt “đã kết nối, chờ số đo” |
| Lỗi chất lượng hiển thị mã `invalid`/`stale` | Diễn giải bằng tiếng Việt ở thông báo trên cùng |

## Ưu tiên tiếp theo

| Ưu tiên | Vấn đề | Hướng xử lý / tiêu chí hoàn thành |
| --- | --- | --- |
| Cao | Mã trạm là định danh kỹ thuật, khó nhận ra trạm ngoài thực địa | Bổ sung tên trạm và vị trí do quản trị viên đặt; mã vẫn xem được trong chi tiết |
| Cao | Chưa có đường dẫn rõ từ cảnh báo đến quy trình ứng phó của đơn vị | Cho phép cấu hình hướng dẫn và đầu mối liên hệ theo từng trạm/mức cảnh báo; xác nhận nội dung với đơn vị vận hành |
| Trung bình | Phần cài đặt trộn ngưỡng vận hành, khóa API và phiên thí nghiệm | Tách quyền người theo dõi và người quản trị; ẩn thao tác quản trị khỏi luồng theo dõi thường ngày |
| Trung bình | Trạng thái trạm chỉ dựa vào thời gian gửi, chưa cho biết lỗi cảm biến cụ thể | Hiển thị lần đo hợp lệ cuối và lời giải thích dễ hiểu cho lỗi nước/mưa |
| Thấp | Biểu đồ và lịch sử nhiều nhãn kỹ thuật | Thử với người dùng thực tế, rút gọn nhãn và ưu tiên xem trên điện thoại |

Các mục cần dữ liệu/quy trình nghiệp vụ mới được ghi làm đề xuất, chưa tự đặt tên trạm hay hướng dẫn ứng phó thay cho đơn vị vận hành.
