# Bàn giao lane business-03 · vai C

Đã triển khai P2-C1 rồi P2-C2 trên nhánh `role/web`, theo `GIAI-DOAN-2.md` và yêu cầu viết C2 trước khi ghép backend. Không commit, không chạy lệnh git ghi. Không sửa `api/`, `risk/`, `scripts/`, `web/console/`, `web/console.html` hoặc ba tệp v1.

## Kết quả

- Bỏ route, liên kết, màn và API chuyên viên khỏi ứng dụng khách hàng; giữ `cases.list()` không có tham số scope. Sau `me()`, vai analyst chuyển tới `/console.html`.
- Phản hồi khách hàng chỉ hiển thị hành động và câu lý do; tương thích `reason || reasons[0].text`. Không hiển thị điểm, mã lý do hay căn cứ chi tiết.
- Trang chủ đủ 12 dịch vụ. Lưới 3 cột, tăng lên 4 cột từ 400 px; dùng biến màu và thành phần cũ. Giữ thẻ tài khoản và giao dịch gần đây.
- Quét mã bằng ô nhập, ba mẫu từ directory, camera khi có BarcodeDetector/getUserMedia; giải phóng camera khi rời màn/pagehide. Luồng chuyển tiền nhận dữ liệu điền sẵn từ mã và hóa đơn.
- Nhận tiền sinh mã chữ và sao chép. Smart OTP làm mới 5 giây, đếm ngược mỗi giây; lấy số tiền từ getTransfer vì otpInbox hiện chưa cung cấp amount.
- Đo mặc định bật, lưu lựa chọn tắt; thông báo ở chào mừng/đăng ký/cài đặt. Passive chỉ lưu thời điểm input, số khoảng dừng và cờ paste; không đọc giá trị ô. Chọn danh bạ hoặc mã nhận tiền để các số đo người nhận bằng 0.
- Thêm hóa đơn, vay/trả nợ, khóa/mở khóa, báo lừa đảo, hạn mức và quản lý phiên. Mọi thao tác ghi qua API wrapper có Idempotency-Key. Ước tính khoản trả tháng dùng công thức trả góp đều, ghi rõ là ước tính; số chính thức dùng monthlyPayment từ backend.

## Kiểm chứng

- `npm run build`: PASS.
- `node scripts/smoke.mjs`: PASS.
- `node e2e/bank-api.mjs`: các kiểm tra API cũ và kiểm tra frontend passive/mã nhận tiền PASS; exit 1 vì ba kiểm tra hợp đồng backend chưa đạt: role customer, role analyst, passive hợp lệ.
- `node e2e/bank-passive.mjs`: PASS; có kiểm mặc định bật/tắt, mốc dừng 1,5–10 giây, giới hạn 100/600000, cờ dán, xóa số đo khi chọn người nhận, round-trip và mã sai.
- API mới có bài kiểm đường chính và lỗi; trả 404 thì in SKIP. Không giả lập kết quả thành công để che backend còn thiếu.
- `e2e/bank-p2-ui.mjs`: đã viết bài kiểm bằng HTTP handler thật, asset/CSP/v1, 12 ô, 11 màn ở 320/390/480/900 px, vùng chạm, mã sai/điền sẵn và nhận tiền. Chưa chạy hết: Edge/Chrome timeout khởi động, Chromium headless một lượt kết nối được nhưng CDP timeout. Chưa xác nhận bố cục bằng trình duyệt, camera thực hoặc clipboard thực.

## Chờ backend để kiểm lại

- `me()` chưa trả role; chưa kiểm tích hợp chuyển hướng analyst và trạng thái userLocked.
- `confirmTransfer(...features.passive)` bị 400 vì trường chưa được chấp nhận. Khi telemetry mặc định bật, xác nhận chuyển tiền trên backend cũ cũng bị lỗi này; cần ghép A1. Không tự bỏ passive khỏi payload.
- `sessions()`, `revokeSession()`.
- `lockAccount()`, `unlockAccount()` cho thành viên và khách dùng thử.
- `limits()`.
- `billers()`, `lookupBill()` và thanh toán hóa đơn qua `createTransfer()`/`confirmTransfer()`.
- `loanOffer()`, `loans()`, `borrow()`, `repay()`.
- `reportAccount()`.

Các nhóm API mới trên đều trả 404 tại bước gọi đầu tiên, nên chưa kiểm được đường chính/lỗi phía sau. Cần chạy lại `node e2e/bank-api.mjs` sau khi ghép A1/A2. Hình dạng risk mới chưa có trên backend này; fallback cũ vẫn giữ để hiển thị một câu lý do.

## Danh sách tệp

- Sửa: `web/src/api.js`, `components.js`, `icons.js`, `main.js`, `telemetry.js`.
- Thêm: `web/src/payment-code.js`.
- Sửa: `web/src/screens/auth.js`, `home.js`, `settings.js`, `shared.js`, `transfer.js`, `welcome.js`.
- Thêm: `web/src/screens/payments.js`, `services.js`.
- Xóa: `web/src/screens/analyst.js`.
- Sửa: `web/styles/screens.css`, `e2e/bank-api.mjs`.
- Thêm: `e2e/bank-passive.mjs`, `e2e/bank-p2-ui.mjs`, `e2e/P2-C-report.md`.
