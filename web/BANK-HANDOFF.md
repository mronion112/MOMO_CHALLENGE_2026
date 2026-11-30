# Bàn giao C0 + C1/C2 tĩnh · lane business-03

URL: `/bank.html`; mở mặc định `#/welcome`. Nhánh `role/web`, không commit.

## Tệp và điểm ghép của lane A

- `web/bank.html`: khung độc lập, chỉ tải `/bank.js` và `/bank.css`.
- `web/src/main.js`: khởi động, gắn màn, trạng thái tải/lỗi và chống phản hồi cũ ghi đè khi đổi màn.
- `web/src/router.js`: hash và năm mục điều hướng; `navigate(route)`, `startRouter(render)`.
- `web/src/api.js`: điểm duy nhất thay bằng lời gọi API thật; `MOCK = true`, hiện không có fetch hay lưu trữ.
- `web/src/format.js`: VND vi-VN và ngày giờ Asia/Ho_Chi_Minh.
- `web/src/components.js`: tạo DOM an toàn, nút/liên kết, ô nhập/lỗi/PIN, tiến trình bước, tải/trống, toast.
- `web/src/screens/{welcome,login,register,auth,home,coming-soon}.js`: màn và biểu mẫu dùng chung.
- `web/styles/{tokens,base,components,screens}.css`: gộp theo đúng thứ tự này.
- `scripts/build.mjs`: chỉ thêm ba tài nguyên `/bank.html`, `/bank.js`, `/bank.css`; giữ cách phục vụ v1.
- `e2e/bank-shell.mjs`: kiểm Chromium cho phạm vi C0–C2, không thay kiểm thử giao dịch C7.

## Chữ ký tạm chờ hợp đồng A

Tất cả trả Promise. Dựa vào NGAN-HANG-SO.md mục 5; chưa khẳng định tương thích hợp đồng v2 chưa được cung cấp.

| Hàm | Phản hồi mẫu / điểm ghép |
|---|---|
| `me()` | `{user, accounts, unread}` → GET /v2/me |
| `accounts()` | `{accounts}`; adapter của GET /v2/me, không tự đặt endpoint mới |
| `entries(accountId, query = {})` | `{entries, nextCursor}` → GET /v2/accounts/:id/entries; query cursor/from/to/direction/min/max/q |
| `login({username,password})` | `{user}` → POST /v2/auth/login |
| `register({username,displayName,password,pin})` | `{user,account}` → POST /v2/auth/register |
| `guest()` | `{user,account,demoPin}` → POST /v2/auth/guest |

`user`: id, username, displayName, kind. `account`: id, number, name, kind, balance, status. `entry`: id, accountId, note, direction, amount, createdAt. Mẫu createdAt hiện là ISO; formatter nhận được cả ISO và milliseconds, cần A chốt. Lỗi giao diện nhận Error có message/status; nhánh 423 đọc retryAfter theo giây, hiện chưa có mô phỏng khóa và đếm ngược thực tế.

## Những gì là mẫu

Toàn bộ sáu hàm trong api.js trả fixture Minh An, tài khoản 0000000101, số dư 20 triệu và năm bút toán hư cấu. Auth bỏ dữ liệu nhập sau kiểm biểu mẫu; không tạo tài khoản, không kiểm mật khẩu, không tạo phiên, không lưu mật khẩu/PIN/token. Tải lại home đọc lại cùng fixture, không phải khôi phục phiên thật. Màn chào mừng/auth/home đều thông báo bản mẫu. Các màn còn lại chỉ hiện Sắp có.

PIN là một ô password dùng bàn phím số, đúng 6 chữ số, có nhãn và lỗi liên kết aria-describedby. Không có sáu tab stop riêng. Thành phần steps đã sẵn để C3 sử dụng; chưa dựng luồng chuyển tiền.

Cần lane A chốt trường dữ liệu, lỗi 423/thời gian khóa và quy tắc mật khẩu phổ biến. Khi ghép thật phải bỏ MOCK, thay lớp api, nối phiên và lỗi xác thực; không dùng phản hồi mẫu làm dự phòng cho lỗi máy chủ.

## Kiểm tra

Chạy `npm run build`, `node scripts/smoke.mjs`, `node e2e/bank-shell.mjs`.
E2E dùng Edge cài sẵn, có thể đặt BROWSER_PATH cho Chromium khác; chạy headless với profile tạm và no-sandbox để renderer chạy được trong môi trường kiểm hạn chế. Không áp dụng cờ này cho ứng dụng người dùng.
E2E kiểm nội dung ba tài nguyên v1 khớp nguyên văn, CSP, dùng thử một chạm, lỗi tại ô và tên chứa markup, ẩn/hiện số dư, tải lại, 11 route ở 320/390/900px, vùng chạm ≥44px, tên dài, không gọi /v1 hay /v2 và không có lỗi JavaScript/CSP. Bỏ qua 404 favicon mặc định do ứng dụng không cung cấp favicon.
Chưa kiểm Safari/Android thật, đăng nhập/khóa tài khoản thật hoặc giao dịch v2.
