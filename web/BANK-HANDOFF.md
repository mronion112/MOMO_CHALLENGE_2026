# Bàn giao C3–C5 mẫu · business-03 / role/web

Đợt này không commit, không chạy lệnh git ghi. Claude Fable điều phối.
URL `/bank.html`, mặc định `#/welcome`. Ba tài nguyên v1 `web/index.html`, `web/app.js`, `web/style.css` giữ nguyên.

## Tệp thay đổi / thêm

- `web/bank.html`: thanh điều hướng mặc định ẩn.
- `web/src/api.js`: chữ ký API cuối theo yêu cầu lượt này, toàn bộ trả Promise; lỗi nghiệp vụ là Error có status/message tiếng Việt. Không fetch. Giao diện không suy ra risk hoặc tự tính số dư.
- `web/src/main.js`: gắn route, kiểm phiên trước mọi route riêng tư, ẩn nav khi chưa có phiên, cập nhật số thông báo mỗi 10 giây; dừng phép đo khi rời luồng.
- `web/src/components.js`, `screens/auth.js`, `screens/home.js`: diễn đạt rõ dữ liệu mẫu; home dùng me() thay adapter accounts() cũ.
- `web/src/telemetry.js`: bốn số đo v1 và phase gồm amountVisibleMs/amountPauseCount/reviewVisibleMs/reviewPauseCount. performance.now, visibilitychange, focus/blur, offline, auxiliary và busy. features() trả null khi tắt; không ghi phím hay nội dung nhập. Đồng ý lưu localStorage, mặc định tắt.
- `web/src/screens/transfer.js`: năm bước, giữ dữ liệu khi quay lại, tra tên/cảnh báo, danh bạ/directory, hóa đơn mẫu, PIN, hộp OTP, năm hành động rủi ro, hỏi thêm ba câu trả lời, tự xác nhận sau Không, phục hồi bằng getTransfer. Chỉ lưu mã lệnh để tra lại sau reload; không tự phát lại xác nhận.
- `web/src/screens/{history,beneficiaries,topup,notifications,settings,shared}.js`: sao kê theo ngày/lọc/tìm/tải thêm/chi tiết; thêm/đổi tên/xóa có xác nhận; nạp; đọc thông báo; đổi bí mật/đăng xuất/đồng ý đo. Bàn chuyên viên vẫn Sắp có.
- `web/styles/screens.css`: select, checkbox, details, bước chuyển tiền và ngắt chữ ở màn nhỏ.
- `e2e/bank-shell.mjs`: mở rộng 12 route, năm nhánh risk, OTP, cả ba câu trả lời, tự xác nhận, 503 rồi tra trạng thái, tiện ích và session guard. BROWSER_PATH chọn Chromium; BANK_SINGLE_PROCESS=1 chỉ là tùy chọn chẩn đoán trong môi trường hạn chế.
- `e2e/bank-contract.mjs`: kiểm API mẫu, năm nhánh, lỗi PIN/OTP, chống ghi nợ lặp, hold không bị chuyển thành completed, phân trang/CRUD, phiên và phép đo bằng đồng hồ xác định.
- `e2e/build-fallback.{ps1,mjs}`: dựng bằng binary esbuild đã cài khi Node không mở được child-process pipe; không thêm phụ thuộc hay sửa build của lane A. Tệp trung gian được dọn sau chạy.

## API và dữ liệu vẫn là mẫu

Tất cả phiên, người dùng, tài khoản, bút toán, danh bạ, thông báo, OTP và đánh giá rủi ro là fixture trong trình duyệt. Không có mạng, cookie phiên thật, sổ cái máy chủ, liên kết nhiều thiết bị hoặc mô hình thật. logoutAll chỉ kết thúc phiên mô phỏng này.

API xuất guest/register/login/logout/logoutAll/me, lookup, entries, topup, createTransfer/requestOtp/confirmTransfer/respondTransfer/getTransfer, beneficiaries.list/add/rename/remove, notifications.list/markRead, sandbox.directory/otpInbox, changePassword/changePin. Chữ ký theo yêu cầu lượt này; danh bạ, directory, OTP và thông báo trả mảng. Thời gian dùng milliseconds. entries dùng direction debit/credit, cursor chuỗi; lọc ngày nhận timestamp milliseconds. Không dùng adapter accounts() cũ nữa.

Phiên và dữ liệu fixture lưu sessionStorage để reload vẫn tra được lệnh, không phải cơ chế xác thực an toàn. Mật khẩu/PIN chỉ ở bộ nhớ: khi reload trở về sample-only-123 / 123456. Register và đổi bí mật có tác dụng trong lượt mở trang; giao diện Cài đặt ghi rõ giới hạn. Dùng thử ngay tạo lại bộ fixture 20 triệu và 25 bút toán mẫu, một danh bạ Lam Chi. Không dùng bí mật thật.

| Cách tái hiện mẫu | Kết quả |
|---|---|
| Lam Chi 0000000202, 100.000 | continue, hoàn tất |
| Lam Chi, 5.555.555 | step_up, bổ sung OTP dù draft không yêu cầu |
| 0000000505 hoặc 0000000606 | lookup cảnh báo, OTP người mới rồi verify |
| Lam Chi, 7.777.777 | hold, chưa trừ tiền |
| Lam Chi, 9.999.999 | block, cancelled + restrictedUntil sau 15 phút |
| Trường Mầm 0000000303 | người mới, requirements.otp=true |
| Lời nhắn chính xác `MẪU: mất phản hồi` | mô phỏng lỗi 503 sau xử lý, UI chưa báo thành công; bấm Kiểm tra lại trạng thái để biết kết quả |

OTP mẫu 246810, gắn mã lệnh, hạn hai phút. Xin lại thay mã cũ của lệnh; xác nhận tiêu thụ challenge. Chưa mô phỏng khóa do nhiều lần thử, mật mã, hạn mức ngày hoặc mọi lỗi máy chủ. Các ngưỡng chọn nhánh trên chỉ để kiểm giao diện, không phải chính sách thật. Mỗi ca block nên dùng thử phiên mới cho ca kế tiếp.

## Bằng chứng lượt này

- `npm run build`: đã chạy, bị môi trường Windows chặn esbuild child-process pipe với `spawn EPERM`; không tuyên bố lệnh chuẩn đã qua.
- `./e2e/build-fallback.ps1`: PASS, bundle browser và server bằng đúng esbuild 0.28.2 đang cài.
- `node scripts/smoke.mjs`: PASS bộ v1.
- `node e2e/bank-contract.mjs`: PASS API mẫu, năm nhánh, 503/getTransfer và phép đo (hiện/ẩn, pause, auxiliary, editReturns, opt-out).
- `node e2e/bank-shell.mjs`: đã cập nhật và chạy. Sáu tài nguyên HTTP trả 200, CSP đúng; ba tài nguyên v1 bằng nguyên văn nguồn. Phần browser chưa hoàn thành: Edge không khởi tạo được DevTools trong môi trường hạn chế; thử Chromium sẵn có gặp lỗi quyền IPC hoặc timeout Network.enable. Chưa xác nhận PASS hình học 320/390/900 và hành vi qua browser cho bản mới.

Cần chạy lại build chuẩn và toàn bộ bank-shell trên máy cho phép tiến trình con/Chromium trước khi nghiệm thu. Không thay kết quả E2E bằng kiểm API. Chưa kiểm điện thoại thật.

## Ghép lượt sau

Lane A thay phần thân api.js bằng fetch và chuẩn hóa phản hồi theo chữ ký này; xóa toàn bộ fixture/sessionStorage mẫu, dùng phiên máy chủ, không lấy mock làm dự phòng khi lỗi. Chốt mảng danh bạ/thông báo/OTP và restrictedUntil milliseconds. Giữ Error.status/message, xử lý lỗi bất định bằng getTransfer trước khi báo kết quả. Đợt này chưa nối Bàn chuyên viên hoặc API v2 thật.
