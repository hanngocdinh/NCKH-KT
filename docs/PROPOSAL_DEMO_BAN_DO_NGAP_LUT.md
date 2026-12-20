# Proposal: Hệ thống bản đồ cảnh báo và dự báo ngập lụt dựa trên mạng lưới thiết bị IoT

## 1. Ý tưởng và mục tiêu

Xây dựng một hệ thống có thể triển khai nhiều thiết bị đo mưa và mực nước tại các vị trí khác nhau. Mỗi thiết bị gửi số liệu về máy chủ; hệ thống phân tích số liệu, dự báo xu hướng mực nước và hiển thị trạng thái từng điểm trên bản đồ web. Người dân có thể mở bản đồ để biết vị trí nào đang có nguy cơ ngập, thời điểm dữ liệu được cập nhật và mức độ tin cậy của thông tin. Người quản lý có thể theo dõi số thiết bị đang hoạt động và xem chi tiết từng trạm.

**Tầm nhìn dài hạn:** một mạng lưới nhiều trạm tạo thành bản đồ quan sát ngập lụt theo thời gian gần thực. Khi mở rộng, hệ thống có thể thêm trạm, lưu lịch sử, gửi cảnh báo theo khu vực và đánh giá mô hình bằng dữ liệu thực địa.

**Phạm vi sản phẩm demo:** dùng **một thiết bị thật trên sa bàn** để chứng minh luồng đo → gửi dữ liệu → dự báo → cảnh báo → hiển thị trên bản đồ. Giao diện và dữ liệu phải được thiết kế theo cấu trúc nhiều trạm để sau này thêm thiết bị mà không phải làm lại sản phẩm. Có thể thêm 2–3 trạm giả lập để trình bày khả năng mở rộng, nhưng phải gắn nhãn **“Dữ liệu mô phỏng”** rõ ràng và tách khỏi trạm thật.

## 2. Người dùng và giá trị sử dụng

- **Người dân:** xem bản đồ, nhận biết trạng thái tại các điểm có trạm đo, xem số đo hiện tại, dự báo ngắn hạn và thời gian cập nhật gần nhất.
- **Người quản lý:** xem tổng số trạm, số trạm đang gửi dữ liệu, trạm có cảnh báo hoặc mất kết nối; chọn từng trạm để xem biểu đồ và lịch sử.
- **Nhóm nghiên cứu:** trình diễn nguyên lý của một hệ thống có thể mở rộng từ một thiết bị demo sang nhiều vị trí lắp đặt.

## 3. Kịch bản demo cần thể hiện

1. Mở website thấy bản đồ và các điểm đặt trạm. Phần thống kê cho biết tổng số trạm, số đang hoạt động, số đang cảnh báo và số mất dữ liệu.
2. Chọn điểm trạm thật trên bản đồ để xem tên địa điểm, mực nước hiện tại, cường độ mưa, mức cảnh báo, thời gian cập nhật và dự báo mực nước sau 15/30/60 giây.
3. Tăng mực nước hoặc tạo mưa trên sa bàn. Thiết bị gửi dữ liệu mới; website cập nhật màu điểm trạm và bảng chi tiết. Khi dự báo chạm ngưỡng cảnh báo, giao diện nêu rõ đây là **cảnh báo dự báo**. Khi số đo thực chạm mức tràn, giao diện nêu rõ đây là **cảnh báo từ cảm biến**.
4. Ngắt kết nối trạm hoặc ngừng gửi dữ liệu. Sau thời gian quy định, điểm trạm chuyển sang trạng thái **Mất dữ liệu**, hiển thị lần cập nhật cuối; không tự kết luận địa điểm an toàn.
5. Chọn một trạm giả lập (nếu có) để thấy website có thể theo dõi nhiều vị trí, với nhãn mô phỏng luôn hiển thị.

## 4. Chức năng cần có cho bản demo

### Bản đồ cho người dân

- Hiển thị marker tại tọa độ của từng trạm; bấm marker mở thẻ thông tin.
- Màu/trạng thái rõ ràng: **Bình thường**, **Cảnh báo**, **Nguy hiểm**, **Mất dữ liệu**, **Chưa đủ dữ liệu**. Không chỉ dùng màu; phải có chữ hoặc biểu tượng.
- Có danh sách trạm để tìm/chọn khi dùng điện thoại hoặc khi các marker nằm gần nhau.
- Hiển thị chú giải, thời gian cập nhật và nhãn **Demo / dữ liệu mô phỏng** khi phù hợp.
- Bản đồ thể hiện **tình trạng tại các điểm đặt trạm**. Không tô vùng ngập hoặc khẳng định toàn tuyến đường bị ngập khi chưa có dữ liệu và phương pháp nội suy được kiểm chứng.

### Chi tiết từng trạm

- Tên trạm, địa điểm, mã thiết bị, tọa độ, trạng thái kết nối.
- Mực nước hiện tại, mưa hiện tại, dự báo theo các mốc cấu hình, ngưỡng cảnh báo và ngưỡng tràn của trạm.
- Biểu đồ mực nước theo thời gian, lịch sử cảnh báo và thời điểm nhận dữ liệu mới nhất.
- Nếu dữ liệu hoặc mô hình chưa sẵn sàng, hiển thị **Chưa đủ dữ liệu / Không có dự báo**; không tự tạo số liệu.

### Quản lý trạm tối thiểu

- Lưu thông tin vị trí của từng `device_id`: tên hiển thị, mô tả địa điểm, vĩ độ, kinh độ và nguồn dữ liệu `real` hoặc `simulated`.
- Mỗi trạm có ngưỡng cảnh báo, ngưỡng tràn và trạng thái riêng.
- Website lấy danh sách và trạng thái trạm từ backend, không viết cứng các marker trong frontend.
- Trang quản trị có thể dùng giao diện hiện có hoặc một bảng đơn giản; thao tác chỉnh sửa được bảo vệ, trong khi trang bản đồ chỉ đọc dành cho người xem.

## 5. Luồng dữ liệu và nền tảng sẵn có

```text
ESP32 + cảm biến mưa/mực nước
    → POST /api/v2/telemetry
    → FastAPI kiểm tra và lưu số liệu theo device_id
    → mô hình dự báo mực nước + quy tắc cảnh báo từng trạm
    → API trạng thái nhiều trạm
    → website bản đồ + trang chi tiết trạm
```

Repository hiện có backend FastAPI, dashboard React, API liệt kê trạm, snapshot, lịch sử và model demo dự báo 15/30/60 **giây**. Hãy dùng lại các phần này. Cần bổ sung thông tin vị trí trạm và dữ liệu tổng hợp cho bản đồ. Model hiện tại được huấn luyện từ dữ liệu synthetic, vì vậy kết quả dự báo trong bản demo phải được ghi rõ là **dự báo thử nghiệm trên sa bàn**; chưa phải dự báo ngập đã kiểm chứng ngoài thực địa.

## 6. Yêu cầu giao diện

- Giao diện tiếng Việt, dễ hiểu với người dân, ưu tiên dùng tốt trên điện thoại.
- Màn hình chính ưu tiên bản đồ; phía trên hoặc dưới có thống kê tổng quan. Khi chọn trạm, mở panel chi tiết mà không làm mất vị trí đang xem.
- Thông tin nguy cơ dễ đọc, có dấu thời gian. Thiết bị mất kết nối phải được phân biệt rõ với trạng thái bình thường.
- Có một chế độ trình diễn để chuyển các trạng thái bình thường → cảnh báo → nguy hiểm → mất dữ liệu, nhưng dữ liệu trình diễn phải được gắn nhãn mô phỏng.

## 7. Tiêu chí hoàn thành demo

- Một trạm thật có thể gửi dữ liệu và xuất hiện đúng vị trí trên bản đồ.
- Cùng một cấu trúc dữ liệu hỗ trợ thêm ít nhất một trạm khác mà không sửa logic giao diện cho từng trạm.
- Marker, số thống kê và panel chi tiết cùng phản ánh trạng thái mới nhất của backend.
- Có thể trình diễn đầy đủ bốn trạng thái: bình thường, cảnh báo, nguy hiểm, mất dữ liệu.
- Dự báo hiển thị đúng đơn vị **giây** và phân biệt số đo thực với giá trị dự báo.
- Giao diện không hiển thị vùng ngập suy đoán như dữ liệu thực.

## 8. Prompt giao cho AI tạo demo

> Hãy phát triển bản demo website bản đồ cảnh báo và dự báo ngập lụt từ repository này. Mục tiêu dài hạn là theo dõi nhiều thiết bị IoT đặt ở nhiều địa điểm; phạm vi demo hiện tại có một thiết bị ESP32 thật trên sa bàn và có thể thêm 2–3 trạm mô phỏng được gắn nhãn rõ ràng. Dùng lại FastAPI, React và các API telemetry/snapshot/history đang có. Bổ sung dữ liệu vị trí theo `device_id` và API tổng hợp trạng thái các trạm. Tạo trang bản đồ responsive bằng tiếng Việt với marker theo mức bình thường/cảnh báo/nguy hiểm/mất dữ liệu/chưa đủ dữ liệu; thẻ chi tiết có mực nước, mưa, dự báo 15/30/60 giây, ngưỡng, biểu đồ và thời gian cập nhật. Có thống kê tổng số trạm, đang hoạt động, đang cảnh báo và mất dữ liệu. Trạm mất dữ liệu không được hiển thị là an toàn. Phân biệt dự báo từ model với số đo thực, phân biệt dữ liệu thật với dữ liệu mô phỏng. Không vẽ vùng ngập khi chỉ có dữ liệu tại các điểm trạm. Cung cấp hướng dẫn chạy demo và kịch bản trình diễn từ bình thường đến cảnh báo, nguy hiểm, mất dữ liệu. Giữ tương thích với luồng nhận dữ liệu ESP32 hiện có.
