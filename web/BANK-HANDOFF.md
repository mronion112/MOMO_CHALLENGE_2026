# Bàn giao nối API v2 · business-03 (C) · Claude Fable

Giao diện gọi `/v2` cùng origin, dùng cookie máy chủ. Không còn dữ liệu tài khoản/ca/OTP giả trong trình duyệt. localStorage chỉ giữ lựa chọn đo thao tác; sessionStorage chỉ giữ ID giao dịch cần khôi phục. PIN khách chỉ ở bộ nhớ, lấy từ `guest().demoPin` và hiện ở trang chủ/bước PIN.

Mọi ghi ngoài `/auth/*` gửi Idempotency-Key. Lỗi mạng/5xx giữ khóa và body trong bộ nhớ để thử lại; confirm giữ nguyên cả features. Khóa không được giữ qua tải lại trang: giao dịch có ID được kiểm tra qua GET trước khi tiếp tục; không tự báo thành công khi chưa có phản hồi máy chủ. Lỗi giữ status, error message và remainingAttempts/lockedUntil/restrictedUntil. 401 PIN/OTP kiểm tra me trước khi quyết định hết phiên; 423 hiện thời điểm mở lại, 429 hiện “Thao tác quá nhanh”.

Khởi động me thành công vào trang chủ; thiếu phiên ở màn chào mừng. Hết phiên trong khi dùng xóa trạng thái phiên phía trình duyệt, về chào mừng với “Phiên đã hết hạn”. Logout chủ động không hiện thông báo hết phiên.

Chuyển tiền: create → PIN → requestOtp/inbox khi cần → confirm; step_up với draft xin OTP rồi xác nhận lại; verify gửi choice hold với yes/unsure, verified với no sau checkbox. Continue/completed, hold, block được hiển thị theo kết quả máy chủ; sau kết quả tải me cập nhật số dư. Không còn nút hóa đơn giả.

Toast tự ẩn sau 4 giây, chiếm vùng riêng trong flex layout, không position fixed phủ tác vụ. Bàn chuyên viên chỉ còn một chú thích ngắn.

## Endpoint còn thiếu và khác biệt cần điều phối

- Router v2 hiện trả 404 cho GET/POST/PATCH/DELETE `/beneficiaries`, GET `/notifications`, POST `/notifications/read`, GET `/cases`, GET `/cases/:id`, POST `/cases/:id/compare`, POST `/cases/:id/review`. Hợp đồng đã nói các nhóm này thuộc gói sau: đây là khoảng trống triển khai đã biết, không tạo dữ liệu thay thế. Các màn báo chưa khả dụng; chuyển tiền vẫn dùng `/sandbox/directory` và lookup.
- Hợp đồng chưa có endpoint hóa đơn; đã bỏ tra hóa đơn giả.
- BankCase trong hợp đồng chưa có `risk`, trong khi thiết kế bàn chuyên viên cần risk.action/score/reasons. Cần thống nhất response trước khi bật bàn thật; endpoint hiện chưa có nên chưa kiểm được giao diện ca thật.
- `respond` quyết định trạng thái theo choice, không theo answer: `hold + yes` trả held đúng yêu cầu giao diện; `verified + yes` vẫn có thể completed (smoke-v2 cũng dùng tổ hợp này). Không xem đây là lệch hợp đồng vì hợp đồng cho phép ba answer; giao diện luôn gửi hold khi trả lời Có/Chưa chắc.

## Kiểm chứng

- `npm run build`, `node --check` toàn bộ web/src và e2e/bank-api.mjs.
- `node e2e/bank-api.mjs`: fetch gọi thẳng handler v2 với SQLite migrations thật và lọ cookie; guest, register/login/me, lookup, OTP, đủ năm risk actions, verify yes → held, sao kê và cặp bút toán, nạp, mất phản hồi network/503 giữ khóa không ghi trùng, sai PIN/khóa PIN, 429 và logout → me 401.
- `e2e/bank-contract.mjs` chuyển thành entry point của bài API thật, bỏ toàn bộ fixture assertions.
- Chromium bị chặn: chưa kiểm hình ảnh/console đợt này. Điều phối cần xem 375px: welcome/auth, PIN khách thực, chuyển người thân qua OTP, người nhận cảnh báo → Có, toast tự tắt và vùng tác vụ không bị che. Bàn chuyên viên hiện báo chưa khả dụng do 404.

Không sửa web/index.html, web/app.js, web/style.css; không sửa api/, risk/, scripts/; không thêm phụ thuộc; không commit hay chạy lệnh git ghi.
