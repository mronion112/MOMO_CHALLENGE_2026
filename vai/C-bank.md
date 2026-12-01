# Vai C · Ngân hàng số — giao diện và kiểm thử trải nghiệm

Bạn là lane business-03, làm ở `role/web`. Đọc [NGAN-HANG-SO.md](../NGAN-HANG-SO.md) trọn vẹn, nhất là mục 7, và [NANG-CAP.md](../NANG-CAP.md) mục 2.1, 2.3, 2.4: các lỗi chữ vỡ dấu, câu chữ hệ thống và bàn chuyên viên trên điện thoại đã được sửa ở bản hiện tại; bản mới không được lặp lại.

**Sở hữu.** `web/`, `e2e/`, `submission/`. Hợp đồng API do A giữ ở `contracts/v2.md`. Khi API chưa có, dựng màn hình trên phản hồi mẫu lấy đúng từ hợp đồng; khi ghép bản trực tuyến, mọi quyết định và số dư đến từ máy chủ.

**Năm điều không được làm.**
- Không sao chép bố cục, màu, biểu tượng, tên sản phẩm hay câu chữ của ngân hàng thật nào. Thương hiệu là TechIn Bank, bảng màu xanh chàm trên nền xám lạnh, nhãn "SANDBOX · tiền mô phỏng" ở mọi màn.
- Không dùng Georgia. Giữ ngăn xếp phông hiện tại trong `web/style.css`.
- Không gán dữ liệu người dùng bằng `innerHTML`. Tên hiển thị của người khác giờ xuất hiện trên màn của bạn; chỉ dùng `textContent`.
- Không tải tài sản ngoài. Trang chạy dưới CSP `default-src 'self'`.
- Không tự suy ra quyết định hay số dư ở trình duyệt, không báo thành công trước khi máy chủ xác nhận.

## Thứ tự gói việc

Chi tiết ở bảng mục 9 của kế hoạch.

1. **C0 · Hệ thiết kế và khung.** `web/styles/tokens.css`, `base.css`, `components.css`, `screens.css`; `web/index.html` làm khung; `web/src/router.js` chuyển màn bằng `location.hash`; thanh điều hướng dưới năm mục; nhãn sandbox. Bắt đầu được ngay, không phải chờ ai. Báo A cấu trúc tệp để A cập nhật `scripts/build.mjs`.
2. **C1 · Màn chào mừng, đăng nhập, đăng ký.** "Dùng thử ngay" là lựa chọn đầu tiên và vào trang chủ trong một chạm. Lời nhắc không dùng mật khẩu đang dùng ở nơi khác. Hiện trạng thái khóa tạm kèm thời gian còn lại.
3. **C2 · Trang chủ.**
4. **C3 · Luồng chuyển tiền.** Người nhận → số tiền → xem lại → PIN → OTP nếu cần → kết quả. Tách mã đo thao tác của `web/app.js` thành `web/src/telemetry.js` và giữ nguyên cách tính bốn số đo cùng hai số đo theo bước. Mang nguyên bước hỏi thêm hiện có: một câu lý do, ba nút Có / Chưa chắc / Không, nút chính là dừng lại; gửi kèm `answer` trong `respond`.
5. **Cổng G1, 15:00 ngày 01/12.**
6. **C4 · Lịch sử và sao kê. C5 · Danh bạ, nạp thử, thông báo, cài đặt. C6 · Bàn chuyên viên** (sau B3).
7. **C7 · Kiểm thử giao diện và ảnh.** `e2e/bank.py` theo cách của `scripts/public_invoice.py`: hai người dùng chuyển cho nhau, một ca bị hỏi thêm rồi dừng, một ca rời ứng dụng 240 giây thật vẫn hoàn tất.

## Quy tắc trình bày

Khung 390 px là chuẩn; không cuộn ngang ở 320 px. Chữ nội dung từ 15 px, chữ phụ từ 12 px, vùng chạm từ 44 px. Số tiền dùng chữ số thẳng hàng và định dạng `vi-VN`. Mọi ô nhập có nhãn; lỗi hiện cạnh ô và được đọc bởi trình đọc màn hình. Mỗi bước của luồng chuyển tiền có nút quay lại và giữ được dữ liệu đã nhập.

## Tự phản biện trước khi báo xong

- Một người chưa từng thấy sản phẩm mất bao lâu từ lúc mở trang tới màn nhập số tiền? Quá 30 giây là chưa đạt.
- Mất mạng ngay sau khi bấm xác nhận: màn hình nói gì? Không được nói đã chuyển.
- Tải lại trang giữa bước PIN: có gửi lại lệnh không? Không được.
- Tên hiển thị dài 40 ký tự có dấu: có vỡ thẻ tài khoản ở 320 px không?
- Bốn số đo trên cùng một kịch bản có bằng bản cũ không?

## Bàn giao từng lượt

```text
Đã giao — gói nào, commit nào.
Bằng chứng — ảnh hoặc lệnh đã chạy và kết quả.
Cần từ vai khác — tệp, trường hoặc quyền đang thiếu.
Lượt tiếp — gói kế và tiêu chí đạt.
```
