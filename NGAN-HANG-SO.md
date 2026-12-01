# TechIn Bank · Ngân hàng số Sandbox — kế hoạch tổng thể

Soạn 23:50 ngày 30/11/2026, nối tiếp [NANG-CAP.md](NANG-CAP.md). Mục tiêu: biến ví thử một màn hình thành một ứng dụng ngân hàng số mô phỏng đầy đủ (đăng ký, đăng nhập, tài khoản, chuyển tiền nội bộ, sao kê, danh bạ, nạp tiền thử, thông báo), để bước hỏi thêm của TechIn Bank diễn ra trong một bối cảnh trông và chạy như thật.

> **Trạng thái triển khai lúc 16:45 ngày 01/12.** Giai đoạn 2 ([GIAI-DOAN-2.md](GIAI-DOAN-2.md)) đã xong, dự án đổi tên hẳn thành TechIn Bank, mã nguồn đã lên GitHub và ngân hàng số đã chạy công khai.
>
> - **Bản đã triển khai:** https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site (`/bank.html` cho khách hàng, `/console.html` cho chuyên viên, `/` là ví v1). Site riêng, cơ sở dữ liệu riêng, công khai không cần đăng nhập; bản dự phòng `nhip-an-bgk` không đổi. Đã áp migration `0000`–`0003`; đã đặt `BANK_SECRET`, `ANALYST_USERS=chuyenvien`, `ANALYST_INVITE`.
> - **Mã nguồn:** `main`, `role/web`, `role/ai` trên https://github.com/mronion112/MOMO_CHALLENGE_2026, cùng một commit. GitHub Actions (`.github/workflows/ci.yml`) chạy mọi bộ kiểm; lần đẩy không tự kích hoạt trên kho này nên phải bấm chạy tay.
> - **Đã kiểm:** mười bộ kiểm và 15 kịch bản tấn công, 4 lành tính qua trên máy và trên GitHub Actions; trên bản đã triển khai (xong lúc 18:27), 14 trong 15 kịch bản tấn công bị chặn hoặc gắn cờ, kịch bản 10 chưa chấm được, hai kịch bản lành tính L1 và L3 bị hỏi một lần do phép thử thiếu một ngày lịch sử (bảng ở [PHAT-HIEN-BAT-THUONG.md](PHAT-HIEN-BAT-THUONG.md) mục 5); 15 màn khách hàng ở 375 px giả lập Android; các nút đóng băng, gỡ hạn chế, thêm cảnh báo của chuyên viên; khóa và mở khóa khẩn cấp.
> - **Chưa kiểm:** điện thoại thật và Safari; quét QR bằng camera; trả nợ khoản vay trên trình duyệt; cài lên màn hình chính; kịch bản 10 trên bản đã triển khai (cần phiên chuyên viên).
> - **Còn lại:** đăng ký tài khoản chuyên viên trên bản đã triển khai; buổi tấn công thử của đội; B4 (thí điểm người thật); bốn tệp nộp.

> **Cập nhật local sau mốc triển khai.** Workspace hiện có benchmark red-team 10.000 episode dùng `risk-engine-v2`, báo cáo tiếng Việt và giao diện cảnh báo khách hàng cho step-up/verify/hold/block. Full locked test: accuracy 74,99%, recall 49,94%; fraud-detection episode scope: 100% trên 1.086 episode, với exclusions được nêu rõ; transaction-level recall lần lượt là 37,48% và 50%. Demo UI local chặn lệnh takeover giả lập 18.810.000₫ và giữ số dư 19.800.000₫. Chi tiết ở [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md) và [evaluation/results/README.md](evaluation/results/README.md). **Các thay đổi benchmark/UI này đã kiểm trong workspace local; trạng thái 16:45 phía trên không chứng minh chúng đã được đẩy lên hoặc triển khai.**

> **Trạng thái 01:00 ngày 01/12 (bản ghi cũ, giữ để đối chiếu; khối mới nhất ở ngay trên).** Các gói A0–A7, A9 (phần kiểm thử), B1–B3, C0–C6 đã xong và nằm trên `main` (commit `54bdfb6`). Chưa làm: A8 (triển khai), B4 (thí điểm người thật), B5, C7 (kịch bản CDP và ảnh), bốn tệp nộp.
>
> - **Ai làm:** business-01 (A) làm backend; business-03 (C) làm giao diện; business-02 và tài khoản Codex mặc định hết hạn mức nên Fable làm thay phần B (chính sách v4, bộ máy rủi ro, bộ gom dữ kiện, bộ tấn công thử) và giao API bàn chuyên viên cho A. Các lane không commit; Fable chạy lại kiểm thử, xem trên trình duyệt rồi mới commit và ghép.
> - **Đã kiểm trên máy:** mọi bộ test qua (`smoke.mjs`, `smoke-v2.mjs`, `schema-check.mjs`, `http-check.mjs`, `risk/test.mjs`, `risk/engine.test.mjs`, `e2e/bank-api.mjs`, `android/qa/check.mjs` 135/135); `scripts/redteam.mjs` đạt 13 kịch bản tấn công và 3 lành tính; trên trình duyệt với máy chủ dev: đăng ký, dùng thử ngay, chuyển 2 triệu có PIN và OTP giữa hai người dùng (số dư 18 và 22 triệu), nhánh hỏi thêm với cả ba câu trả lời, bàn chuyên viên phạm vi của tôi và tất cả, tám màn ở 320 px không cuộn ngang.
> - **Chưa kiểm:** bản triển khai (chưa có), hai người trên hai máy qua URL công khai, điện thoại thật, Safari, trình đọc màn hình thật, nhánh tạm khóa và nhánh mất mạng trên trình duyệt (mới kiểm ở mức API).
> - **Khác kế hoạch:** ứng dụng ngân hàng ở `/bank.html` trong cùng bản dựng với ví v1 ở `/`, nên không cần URL mới; thêm lớp phát hiện bất thường ([PHAT-HIEN-BAT-THUONG.md](PHAT-HIEN-BAT-THUONG.md)) và hướng dẫn tấn công thử ([TAN-CONG-THU.md](TAN-CONG-THU.md)); thêm migration `0002_expiry.sql` để dọn khách hết hạn.
> - **Để triển khai cần:** áp migration `0001` và `0002` trên D1; đặt `BANK_SECRET` (ít nhất 32 ký tự ngẫu nhiên, giữ nguyên suốt vòng đời DB) và `ANALYST_USERS`; đăng ký tên chuyên viên trước khi công khai URL; chạy `node scripts/redteam.mjs --url <địa chỉ>`.

> **Tên và giao diện, cập nhật 01/12.** Ứng dụng ngân hàng ở `/bank.html` mang tên **TechIn Bank** với hệ thiết kế riêng (xanh chàm trên nền xám lạnh, thẻ tài khoản có họa tiết đường vân kiểu in bảo an, biểu trưng hai vạch "một nhịp dừng"). Không dùng tài sản hay bố cục của ngân hàng thật. Từ 01/12 cả dự án dùng một tên **TechIn Bank**: ví v1 (`/`), tài liệu, tên gói và tên cookie đều đã đổi. Tên cũ chỉ còn ở ba chỗ không đổi được mà không làm hỏng thứ đang chạy: địa chỉ bản dự phòng `nhip-an-bgk`, đường tải APK 0.2.0 và mã gói Android `vn.nhipan.trial`.

Tài liệu này chưa kèm mã. Gói việc cho từng lane Codex nằm ở mục 9 và ba tệp [vai/A-bank.md](vai/A-bank.md), [vai/B-bank.md](vai/B-bank.md), [vai/C-bank.md](vai/C-bank.md).

## 0. Ba quyết định cần trưởng nhóm chốt trước khi chạy

1. **Thương hiệu.** Tên **TechIn Bank**, bảng màu xanh chàm trên nền xám lạnh, thêm nhãn cố định "SANDBOX · tiền mô phỏng". Giao diện đi theo quy ước chung của ứng dụng tài chính (thẻ tài khoản, thanh điều hướng dưới, luồng chuyển tiền nhiều bước) nhưng **không sao chép** bố cục, màu, biểu tượng, tên sản phẩm hay câu chữ của Techcombank, MB hay ngân hàng nào khác. Lý do: thể lệ yêu cầu khai báo tài sản có sẵn, và một bản nhái thương hiệu ngân hàng thật là rủi ro pháp lý lẫn rủi ro bị hiểu là công cụ giả mạo.
2. **Bản đang công khai là phương án dự phòng.** Ngân hàng số được triển khai ở **một URL mới**. URL `nhip-an-bgk` hiện tại giữ nguyên cho đến khi bản mới qua cổng G2 (mục 8). Không qua cổng thì nộp bản cũ đã sửa theo NANG-CAP.
3. **Lịch.** Hạn chính thức là 23:59:59 ngày 03/12. Đề nghị dời mốc khóa tính năng từ 20:00 ngày 01/12 sang **12:00 ngày 02/12** cho riêng nhánh ngân hàng, quay video chiều 02/12, nộp trước 12:00 ngày 03/12. Đây là thay đổi lịch của đội, cần trưởng nhóm đồng ý.

**Điều kế hoạch này không giải quyết.** Ngân hàng số nâng điểm "độ hoàn thiện" và làm ca trình diễn thuyết phục hơn. Nó không trả lời câu hỏi "AI cốt lõi ở đâu" (NANG-CAP mục 2.2). Vì vậy lane B **không** làm giao diện ngân hàng: B giữ phần mô hình, ngữ cảnh thật từ lịch sử giao dịch, và thí điểm người thật.

## 1. Phạm vi

| Nhóm | Có trong bản nộp (M1–M3) | Để sau cuộc thi (M4) |
|---|---|---|
| Xác thực | Đăng ký, đăng nhập, "dùng thử ngay" không cần tài khoản, đăng xuất, đăng xuất mọi thiết bị, đổi mật khẩu, đổi PIN, khóa tạm khi sai nhiều lần | Khôi phục mật khẩu, gắn thiết bị, sinh trắc mô phỏng, xác thực hai lớp khi đăng nhập |
| Tài khoản | Một tài khoản thanh toán mỗi người, số tài khoản có số kiểm tra, ẩn/hiện số dư | Nhiều tài khoản, ngăn tiết kiệm, đóng tài khoản |
| Chuyển tiền | Nội bộ giữa các tài khoản sandbox theo số tài khoản, tra tên người nhận, PIN mỗi lệnh, OTP mô phỏng theo luật, bước hỏi thêm của TechIn Bank, hạn mức ngày | Chuyển theo lịch, QR, hóa đơn, liên ngân hàng mô phỏng |
| Sổ sách | Sổ cái kép, lịch sử biến động, sao kê có lọc và tìm kiếm | Xuất PDF, đối soát cuối ngày |
| Tiện ích | Danh bạ thụ hưởng, nạp tiền thử, thông báo biến động số dư | Thông báo đẩy, PWA |
| Vận hành | Bàn chuyên viên trên dữ liệu mới, dòng thời gian từng ca, câu trả lời của người gửi được lưu | Vai chuyên viên xem liên người dùng, phân quyền, SLA |

Ứng dụng chỉ dùng tiền mô phỏng và danh tính hư cấu. Không thu email, số điện thoại, giấy tờ. Màn đăng ký ghi rõ: **không dùng mật khẩu bạn đang dùng ở nơi khác**.

## 2. Công nghệ

Giữ nguyên nền hiện có; không thêm framework.

| Lớp | Chọn | Vì sao |
|---|---|---|
| Máy chủ | Worker chuẩn Fetch hiện có, thêm `/v2/*` | Đã chạy, đã có chống lặp, kiểm đầu vào, kiểm thử |
| Lưu trữ | D1/SQLite, migration `drizzle/0001_bank.sql` | Giao dịch nguyên tử bằng `db.batch`, ràng buộc và trigger như v1 |
| Giao diện | HTML, CSS, JavaScript thuần, chia module trong `web/src/`, gộp bằng esbuild đã cài | Ứng dụng lên khoảng 12 màn hình, một tệp 560 dòng không còn đủ; chưa cần framework |
| Điều hướng | `location.hash` (`#/home`, `#/transfer`) | Có sẵn trong trình duyệt, tải lại giữ đúng màn |
| Phông, biểu tượng | Phông hệ thống (ngăn xếp đã sửa); biểu tượng SVG nội tuyến, tối đa 15 cái lấy từ Lucide (giấy phép ISC), khai trong README | Không tải tài sản ngoài, khớp CSP `default-src 'self'` |
| Băm mật khẩu | Quyết định bằng phép đo ở gói A1 (mục 6.1) | Giới hạn CPU của nền tảng triển khai chưa biết |
| Phiên | Token ngẫu nhiên 256 bit trong cookie `HttpOnly; Secure; SameSite=Lax`, máy chủ lưu SHA-256 của token | Thu hồi được ngay, trình duyệt không đọc được token. Không dùng JWT vì JWT không thu hồi được nếu thiếu danh sách chặn |
| Kiểm thử | `node` thuần cho API (`scripts/smoke-v2.mjs`), kịch bản CDP như `scripts/public_invoice.py` cho giao diện | Dùng lại cách đội đang làm |

`/v1/*` giữ nguyên hành vi: nó là bản dự phòng, là API cho người tích hợp và là thứ APK cùng kịch bản kiểm thử hiện có dựa vào.

## 3. Cấu trúc thư mục

```
api/
  worker.js                 v1, không đổi hành vi
  lib/http.js               json, readJSON, HttpError, kiểm HTTPS và Origin (tách từ worker.js)
  lib/idempotency.js        lớp Write, nhận tên bảng và cột phạm vi
  lib/evaluate.js           bọc risk.assess, kiểm lược đồ đầu ra, dự phòng khi lỗi
  v2/router.js              bảng đường dẫn → hàm xử lý, kiểm phiên
  v2/password.js            hashSecret, verifySecret, chuỗi PHC có phiên bản
  v2/auth.js                đăng ký, khách, đăng nhập, đăng xuất, đổi mật khẩu và PIN, giới hạn thử
  v2/accounts.js            tài khoản, bút toán, sao kê, nạp tiền thử
  v2/transfers.js           tra người nhận, tạo lệnh, xác nhận bằng PIN, OTP, phản hồi
  v2/beneficiaries.js
  v2/notifications.js
  v2/cases.js               bàn chuyên viên: danh sách, chi tiết, dòng thời gian, so sánh, nhãn   (B)
  v2/sandbox.js             danh bạ mẫu, danh sách cảnh báo mô phỏng, hộp OTP                      (B)
drizzle/0001_bank.sql
contracts/v2.md
risk/                       thêm ngữ cảnh v2 và chính sách v4                                        (B)
web/
  index.html                khung ứng dụng
  src/main.js api.js router.js format.js telemetry.js
  src/screens/              login register home transfer review result history beneficiaries
                            topup notifications settings analyst
  styles/                   tokens.css base.css components.css screens.css → gộp thành style.css
scripts/                    build.mjs, smoke.mjs (v1), smoke-v2.mjs
e2e/bank.py
```

## 4. Lược đồ dữ liệu (`drizzle/0001_bank.sql`)

Tiền là `INTEGER` đồng. Thời điểm là `INTEGER` mili giây. Mọi bảng mới có tiền tố rõ nghĩa và không đụng bảng v1.

| Bảng | Cột chính | Ràng buộc đáng chú ý |
|---|---|---|
| `users` | `id`, `username` (NULL với khách), `display_name`, `kind` (`member`/`guest`/`system`), `password_hash`, `pin_hash`, `pin_fails`, `pin_locked_until`, `created_at`, `expires_at` | `username` duy nhất không phân biệt hoa thường; khách không có `password_hash`; khách hết hạn sau 24 giờ |
| `sessions` | `id`, `user_id`, `token_hash`, `created_at`, `last_seen_at`, `expires_at` | `token_hash` duy nhất, dài 64; xóa theo người dùng |
| `auth_throttle` | `key` (băm của `login:<username>` hoặc `ip:<địa chỉ>`), `fails`, `window_start`, `locked_until` | Một dòng mỗi khóa |
| `accounts` | `id`, `user_id`, `number`, `name`, `kind` (`payment`/`system`), `balance`, `status` (`active`/`frozen`), `created_at` | `number` duy nhất; `balance >= 0` trừ tài khoản hệ thống |
| `bank_transfers` | `id`, `from_account_id`, `to_account_id`, `amount`, `note`, `kind` (`transfer`/`topup`), `status`, `context_json`, `features_json`, `assessment_json`, `final_choice`, `sender_answer` (`yes`/`unsure`/`no`), `review`, `review_note`, `pin_verified_at`, `otp_required`, `created_at`, `completed_at` | Cùng bộ CHECK và trigger bất biến, chuyển trạng thái như bảng `transfers` của v1; `from_account_id <> to_account_id` |
| `ledger_entries` | `id`, `transfer_id`, `account_id`, `direction` (`debit`/`credit`), `amount`, `balance_after`, `created_at` | Duy nhất theo (`transfer_id`, `account_id`, `direction`); mỗi lệnh hoàn tất có đúng một dòng nợ và một dòng có cùng số tiền |
| `otp_challenges` | `transfer_id`, `code_hash`, `attempts`, `expires_at`, `consumed_at` | Một thử thách mỗi lệnh; hết hạn sau 2 phút; tối đa 3 lần thử |
| `beneficiaries` | `id`, `user_id`, `account_id`, `nickname`, `created_at` | Duy nhất theo (`user_id`, `account_id`) |
| `notifications` | `id`, `user_id`, `kind`, `title`, `body`, `transfer_id`, `created_at`, `read_at` | Chỉ mục (`user_id`, `created_at`) |
| `audit_events` | `id`, `user_id`, `transfer_id`, `kind`, `detail_json`, `created_at` | Chỉ thêm, không sửa; không chứa mật khẩu, PIN hay OTP |
| `watchlist` | `account_id`, `reason`, `source` | Danh sách cảnh báo **mô phỏng**, chỉ gồm tài khoản mẫu |
| `bank_idempotency` | như bảng `idempotency` của v1, cột phạm vi là `scope_id` (mã người dùng) | Khóa chính (`scope_id`, `method`, `path`, `request_key`) |

**Trigger hoàn tất lệnh** (một giao dịch DB): trừ người gửi với điều kiện đủ số dư, cộng người nhận, ghi hai dòng sổ cái kèm `balance_after`, ghi hai thông báo, ghi một `audit_events`. Thiếu bước nào thì hủy toàn bộ.

**Tài khoản hệ thống** `NGUON-NAP-THU` là bên nợ của mọi lệnh nạp tiền thử và của 20 triệu khởi tạo, nên sổ cái luôn cân. Kiểm tra cân: tổng nợ bằng tổng có trên toàn bảng.

**Dữ liệu mẫu** (gói B2): năm tài khoản đối ứng cố định — người thân, trường học, đơn vị hóa đơn, và hai tài khoản nằm trong `watchlist` để thử ca "tài khoản an toàn".

## 5. API v2

Mọi yêu cầu ghi dùng `Content-Type: application/json` và `Idempotency-Key`, trừ nhóm `auth`. Lỗi trả `{error}` bằng tiếng Việt với mã như v1; thêm `423` khi PIN hoặc đăng nhập đang bị khóa tạm.

| Nhóm | Phương thức và đường dẫn | Thân yêu cầu → kết quả |
|---|---|---|
| Xác thực | `POST /v2/auth/register` | `{username, displayName, password, pin}` → `201 {user, account}`, đặt cookie |
| | `POST /v2/auth/guest` | `{}` → `201 {user, account, demoPin}`; tài khoản dùng một lần, 24 giờ |
| | `POST /v2/auth/login` | `{username, password}` → `200 {user}`; sai trả `401` cùng một câu cho mọi nguyên nhân |
| | `POST /v2/auth/logout`, `POST /v2/auth/logout-all` | `{}` → `200` |
| | `GET /v2/me` | → `{user, accounts[], unread}` |
| | `POST /v2/me/password`, `POST /v2/me/pin` | `{current, next}` / `{password, nextPin}` → `200`; đổi mật khẩu thu hồi mọi phiên khác |
| Tài khoản | `GET /v2/accounts/lookup?number=` | → `{number, displayName, warning}`; `warning` có khi tài khoản thuộc danh sách cảnh báo mô phỏng; giới hạn 30 lần/phút |
| | `GET /v2/accounts/:id/entries` | Tham số `cursor, from, to, direction, min, max, q` → `{entries[], nextCursor}`; 20 dòng mỗi trang |
| | `POST /v2/topups` | `{accountId, amount}` → `201`; tối đa 50 triệu mỗi lần, 200 triệu mỗi ngày |
| Chuyển tiền | `POST /v2/transfers` | `{fromAccountId, toNumber, amount, note}` → `201 {id, status:'draft', payee, requirements:{pin, otp}}` |
| | `POST /v2/transfers/:id/otp` | `{}` → `200 {expiresAt}`; mã chỉ xuất hiện ở hộp OTP mô phỏng |
| | `POST /v2/transfers/:id/confirm` | `{pin, otp?, features}` → `200 {id, status, balance, assessment}`; sai PIN trả `401` kèm số lần còn lại |
| | `POST /v2/transfers/:id/respond` | `{choice, answer?}` → như v1, thêm lưu `sender_answer` |
| | `GET /v2/transfers/:id` | → chi tiết lệnh của chính người gửi hoặc người nhận |
| Danh bạ | `GET/POST /v2/beneficiaries`, `PATCH/DELETE /v2/beneficiaries/:id` | `{toNumber, nickname}` |
| Thông báo | `GET /v2/notifications?after=`, `POST /v2/notifications/read` | `{ids}` hoặc `{all:true}` |
| Sandbox | `GET /v2/sandbox/directory`, `GET /v2/sandbox/otp-inbox` | Tài khoản mẫu để thử; mã OTP mô phỏng của chính người dùng |
| Bàn chuyên viên | `GET /v2/cases`, `GET /v2/cases/:id`, `POST /v2/cases/:id/compare`, `POST /v2/cases/:id/review` | Chi tiết ca gồm `timeline[]` lấy từ `audit_events`; nhãn kèm `note` được lưu |

**Ngữ cảnh do máy chủ dựng** (thay cho nút "nhóm người nhận" của v1):

- `newPayee`: tài khoản gửi chưa từng có lệnh hoàn tất tới tài khoản nhận.
- `amountBand`: giữ ngưỡng 500 nghìn và 5 triệu.
- `payeeFlagged`: tài khoản nhận nằm trong `watchlist`.

Hai trường đầu giữ nguyên hợp đồng của bộ chấm nên APK và phép đối chiếu 135 tổ hợp không đổi. `payeeFlagged` là luật ngữ cảnh mới của chính sách v4 (gói B1).

## 6. Luồng bảo mật

### 6.1 Băm mật khẩu và PIN

Một hàm duy nhất `hashSecret(secret)` trả chuỗi dạng PHC (`$thuật-toán$tham-số$muối$băm`), để đổi thuật toán hoặc tham số sau này mà không phải đặt lại mật khẩu: lần đăng nhập đúng kế tiếp sẽ băm lại.

Thứ tự ưu tiên, quyết định bằng phép đo ở gói A1 trên **chính nền tảng triển khai**:

1. **Argon2id** qua WebAssembly, tham số tối thiểu của OWASP: bộ nhớ 19 MiB, 2 vòng, 1 luồng.
2. **scrypt** (N = 2^17, r = 8, p = 1) nếu môi trường có `node:crypto`.
3. **PBKDF2-HMAC-SHA256** bằng Web Crypto với số vòng cao nhất nền tảng cho phép. OWASP khuyến nghị 600.000 vòng; Cloudflare Workers từng chặn ở 100.000. Nếu rơi về mức này phải ghi rõ trong README là dưới khuyến nghị.

**Bản đầu tiên** dùng phương án 3 với số vòng lấy từ biến môi trường `PBKDF2_ITERATIONS`, mặc định 100.000 để chạy được trên mọi nền tảng. Sau lần triển khai đầu, đo trên nền tảng thật rồi nâng số vòng hoặc chuyển lên phương án 1–2; người dùng cũ được băm lại ở lần đăng nhập kế tiếp.

Muối 16 byte ngẫu nhiên cho từng người. Nếu nền tảng có biến bí mật thì thêm "tiêu" (HMAC với khóa ngoài DB); nếu không có thì bỏ, không lưu tiêu chung DB với băm.

PIN 6 số có entropy thấp nên an toàn dựa vào giới hạn thử, không dựa vào băm: 5 lần sai khóa PIN 15 phút, ghi `audit_events`.

Nguồn: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [giới hạn PBKDF2 trên workerd, issue 1346](https://github.com/cloudflare/workerd/issues/1346) (thảo luận năm 2023; chưa xác nhận được mức hiện hành, vì thế mới cần gói A1).

### 6.2 Đăng ký và đăng nhập

- Tên đăng nhập 3–20 ký tự `a–z 0–9 _`. Tên hiển thị 2–40 ký tự chữ và dấu cách. Mật khẩu từ 10 ký tự, khác tên đăng nhập, không nằm trong danh sách 200 mật khẩu phổ biến; không ép ký tự đặc biệt.
- Đăng nhập sai luôn trả cùng một câu và vẫn chạy một lần băm giả khi tên không tồn tại, để không lộ tên nào có thật qua nội dung hay thời gian.
- Giới hạn: 5 lần sai liên tiếp cho một tên thì khóa 15 phút; 30 lần đăng ký hoặc đăng nhập mỗi 6 phút cho một địa chỉ IP (cùng cơ chế `session_limits`).
- Đăng nhập thành công cấp token mới, không tái dùng token cũ.

### 6.3 Phiên

Hết hạn sau 15 phút không hoạt động và tối đa 12 giờ; khách tối đa 24 giờ. Mọi truy vấn dữ liệu đều có điều kiện theo mã người dùng lấy từ phiên, không lấy từ thân yêu cầu. Đăng xuất xóa dòng phiên. Đổi mật khẩu xóa mọi phiên khác.

### 6.4 Xác nhận giao dịch

```
tạo lệnh ──► xem lại ──► nhập PIN ──► [OTP mô phỏng nếu luật yêu cầu] ──► TechIn Bank đánh giá
                                                                            │
                                    hoàn tất ◄── tiếp tục ◄── người gửi trả lời ◄── hỏi thêm
                                                                            └──► dừng để kiểm tra
```

- OTP bắt buộc khi người nhận mới **hoặc** số tiền từ 10 triệu (mốc mượn từ Quyết định 2345, ở đây chỉ là mô phỏng).
- Mã OTP 6 số, băm trước khi lưu, sống 2 phút, dùng một lần, và **gắn với đúng lệnh**: đổi số tiền hay người nhận nghĩa là lệnh mới và mã mới.
- PIN và OTP được kiểm trước khi đánh giá. Lệnh bị hỏi thêm rồi được người gửi xác nhận thì không hỏi lại PIN.
- Chống lặp, hai xác nhận đồng thời, và "dừng luôn dùng được trước ghi nợ" giữ đúng quy tắc của `contracts/v1.md` mục 5–6.

### 6.5 Danh sách kiểm trước khi phát hành

| Rủi ro | Biện pháp | Kiểm bằng |
|---|---|---|
| Đọc dữ liệu người khác | Mọi truy vấn lọc theo người dùng của phiên | Người B gọi mọi đường dẫn với mã của người A → `404` |
| Dò mật khẩu, PIN, OTP | Giới hạn thử và khóa tạm | Lần sai thứ 6 trả `423` |
| Dò số tài khoản | Giới hạn tra cứu 30 lần/phút | Lần thứ 31 trả `429` |
| Chèn mã qua tên hiển thị | Chỉ gán bằng `textContent`; CSP `default-src 'self'`; kiểm ký tự khi đăng ký | Đăng ký tên chứa `<img onerror>` bị từ chối |
| Giả mạo yêu cầu từ trang khác | `SameSite=Lax`, kiểm `Origin`, chỉ nhận JSON | Yêu cầu có `Origin` lạ → `403` |
| Gửi trùng, chạy đua | `Idempotency-Key` và giao dịch DB | Hai xác nhận song song → một cặp bút toán |
| Lộ bí mật qua log | Không ghi mật khẩu, PIN, OTP, token vào log hay `audit_events` | Tìm chuỗi thử trong log sau khi chạy kiểm thử |
| Sổ cái lệch | Trigger nguyên tử, kiểm tổng nợ bằng tổng có | Khẳng định cuối `smoke-v2.mjs` |

## 7. Giao diện

Ưu tiên điện thoại, khung 390 px; trên màn rộng hiển thị cột giữa rộng tối đa 480 px, riêng bàn chuyên viên dùng toàn chiều ngang.

| Màn | Nội dung |
|---|---|
| Chào mừng | Ba lựa chọn: Dùng thử ngay, Đăng nhập, Tạo tài khoản. Nhãn sandbox và lời nhắc không dùng mật khẩu thật |
| Trang chủ | Thẻ tài khoản (tên, số tài khoản, số dư có nút ẩn/hiện), bốn tác vụ nhanh (Chuyển tiền, Nạp thử, Danh bạ, Sao kê), năm giao dịch gần nhất |
| Chuyển tiền | Bước 1 người nhận (danh bạ, tài khoản mẫu, nhập số và tra tên) → bước 2 số tiền và lời nhắn → bước 3 xem lại → bước 4 PIN → bước 5 OTP nếu cần → kết quả. Thanh tiến trình và nút quay lại ở mọi bước |
| Hỏi thêm | Giữ nội dung đã làm ở NANG-CAP việc 2: một câu lý do, ba nút trả lời, nút chính là dừng lại |
| Lịch sử | Danh sách theo ngày, lọc theo chiều tiền và khoảng thời gian, tìm theo tên hoặc lời nhắn, chạm để xem chi tiết |
| Danh bạ, Nạp thử, Thông báo, Cài đặt | Thêm, sửa, xóa người thụ hưởng; nạp tiền mô phỏng; danh sách thông báo có trạng thái đã đọc; đổi mật khẩu, đổi PIN, đăng xuất mọi thiết bị, bật tắt đo thao tác |
| Bàn chuyên viên | Hàng chờ xếp theo điểm, chi tiết ca có dòng thời gian, bốn số đo, câu trả lời của người gửi, so ba chính sách, nhãn kèm ghi chú |

Điều hướng dưới gồm năm mục: Trang chủ, Chuyển tiền, Lịch sử, Thông báo, Cài đặt. Bàn chuyên viên mở từ Cài đặt và từ liên kết ở đầu trang trên màn rộng.

Quy tắc chung: chữ nội dung từ 15 px, chữ phụ từ 12 px, vùng chạm từ 44 px, không cuộn ngang ở 320 px, số tiền dùng chữ số thẳng hàng. Mã đo thao tác trong `web/app.js` được tách thành `telemetry.js` và giữ nguyên cách tính.

## 8. Mốc và cổng quyết định

| Mốc | Thời điểm (GMT+7) | Nội dung | Qua khi |
|---|---|---|---|
| **M0 · Nền** | đến 09:00 ngày 01/12 | Hợp đồng v2, migration, phép đo băm, khung giao diện, URL mới | A0, A1, C0 xong; `smoke.mjs` v1 vẫn qua |
| **M1 · Bản chạy được** | 09:00–15:00 ngày 01/12 | Đăng ký, đăng nhập, dùng thử ngay, trang chủ, chuyển nội bộ có PIN, sổ cái kép, lịch sử, bước hỏi thêm | **Cổng G1 lúc 15:00:** hai người dùng trên hai máy chuyển cho nhau qua URL mới, số dư và lịch sử hai bên khớp |
| **M2 · Đủ tính năng** | 15:00–22:00 ngày 01/12 | OTP mô phỏng, danh bạ, sao kê có lọc, nạp thử, thông báo, tra tên và cảnh báo người nhận, bàn chuyên viên v2, ngữ cảnh thật | `smoke-v2.mjs` qua toàn bộ; đi hết bảng màn hình mục 7 trên điện thoại |
| **M3 · Chắc chắn** | 08:00–12:00 ngày 02/12 | Danh sách kiểm 6.5, khung 320 px, kiểm thử giao diện tự động, ZIP chạy từ thư mục sạch | **Cổng G2 lúc 12:00:** toàn bộ 6.5 qua, `e2e/bank.py` qua trên URL mới, hai người ngoài đội dùng được không cần hướng dẫn |
| Nộp | chiều 02/12 → trước 12:00 ngày 03/12 | Video, slide, hướng dẫn một trang có tài khoản dùng thử, README | Bốn tệp từ cùng một bản |
| **M4** | sau cuộc thi | Cột phải của bảng mục 1 | — |

**Nếu trượt G1:** dừng nhánh ngân hàng ở đó, ba lane quay lại bản v1 và NANG-CAP việc 6–8. **Nếu trượt G2:** nộp bản v1; ngân hàng số đưa vào slide như hướng phát triển, không đưa vào đường dẫn nộp.

## 9. Gói việc

Ký hiệu: **A** = lane business-01 trên `main`, **B** = business-02 trên `role/ai`, **C** = business-03 trên `role/web`. Quyền sở hữu tệp giữ như [CHAY-3-CLI.md](CHAY-3-CLI.md), thêm ngoại lệ: B sở hữu `api/v2/cases.js` và `api/v2/sandbox.js`.

| Gói | Lane | Mốc | Cần trước | Đầu vào | Đầu ra | Nghiệm thu |
|---|---|---|---|---|---|---|
| **A0** Hợp đồng và lược đồ | A | M0 | — | Mục 4–6 tài liệu này | `contracts/v2.md`, `drizzle/0001_bank.sql`, `scripts/local-db.mjs` nạp cả hai migration | Kiểu dữ liệu, mã lỗi, ví dụ yêu cầu và phản hồi cho mọi dòng mục 5; migration chạy được trên SQLite trống; B và C nhận hash commit |
| **A1** Đo băm mật khẩu | A | M0 | — | Mục 6.1 | `api/v2/password.js`, bảng số đo trong README | Đo thời gian và CPU cho ba phương án trên nền tảng triển khai; chọn một và ghi lý do; băm rồi kiểm đúng/sai có kiểm thử; đổi tham số thì đăng nhập kế tiếp băm lại |
| **A2** Tách thư viện dùng chung | A | M0 | — | `api/worker.js` | `api/lib/*.js` | `scripts/smoke.mjs` qua không sửa; không đổi hành vi v1 |
| **A3** Xác thực và phiên | A | M1 | A0, A1, A2 | Mục 6.2–6.3 | `api/v2/auth.js`, `router.js` | Đăng ký, khách, đăng nhập, đăng xuất, `GET /v2/me`; sai 5 lần bị khóa; tên không tồn tại và mật khẩu sai trả cùng nội dung; phiên hết hạn trả `401` |
| **A4** Tài khoản và sổ cái | A | M1 | A0, A2 | Mục 4 | `api/v2/accounts.js`, trigger | Đăng ký cấp tài khoản và 20 triệu qua bút toán từ `NGUON-NAP-THU`; nạp thử theo hạn mức; sao kê lọc đủ bảy tham số và phân trang ổn định; tổng nợ bằng tổng có |
| **A5** Chuyển tiền | A | M1 | A3, A4 | Mục 5, 6.4; `contracts/v1.md` mục 5–6 | `api/v2/transfers.js` | Tra tên; tạo, xác nhận bằng PIN, phản hồi; hai xác nhận song song tạo một cặp bút toán; lệnh dừng không ghi sổ; người nhận thấy tiền và thông báo; sai PIN 5 lần trả `423` |
| **A6** OTP mô phỏng | A | M2 | A5 | Mục 6.4 | Bổ sung `transfers.js` | Mã gắn với lệnh, hết hạn 2 phút, sai 3 lần phải xin mã mới, dùng lại mã bị từ chối |
| **A7** Danh bạ và thông báo | A | M2 | A3 | Mục 5 | `beneficiaries.js`, `notifications.js` | Thêm, sửa, xóa; không trùng; thông báo mới nhất trước, đánh dấu đã đọc; người khác không đọc được |
| **A8** Dựng và triển khai | A | M0→M3 | C0 | `scripts/build.mjs` | Gộp `web/src` và `web/styles`; URL mới; cách lùi bản | Bản mới chạy ở URL riêng; URL cũ không đổi; tiêu đề bảo mật có đủ; ghi cách áp migration và lùi bản vào README |
| **A9** Kiểm thử và gói nộp | A | M3 | mọi gói | Mục 6.5 | `scripts/smoke-v2.mjs`, ZIP | Mỗi dòng 6.5 có một khẳng định; giải nén ZIP ở thư mục sạch, chạy theo README được |
| **B1** Ngữ cảnh thật và chính sách v4 | B | M2 | A0 | Mục 5 phần ngữ cảnh | `risk/index.js`, `risk/test.mjs` | `payeeFlagged` luôn dẫn tới hỏi thêm, kể cả khi tắt đo; `newPayee` và `amountBand` cho kết quả y như v3.1; `android/qa/check.mjs` vẫn qua 135/135 |
| **B2** Dữ liệu mẫu và sandbox | B | M1 | A0 | Mục 4 phần dữ liệu mẫu | `api/v2/sandbox.js`, phần chèn dữ liệu trong migration | Năm tài khoản mẫu có sẵn sau migration; hai tài khoản trong `watchlist`; hộp OTP chỉ trả mã của chính người dùng |
| **B3** Bàn chuyên viên v2 | B | M2 | A5 | NANG-CAP mục 2.3–2.4 | `api/v2/cases.js` | Danh sách xếp theo điểm rồi thời gian; chi tiết có `timeline`, bốn số đo, `senderAnswer`; so sánh kèm `explain`; nhãn và ghi chú được lưu, sửa nhãn ghi thêm `audit_events` |
| **B4** Thí điểm người thật | B + trưởng nhóm | M2–M3 | A5, C3 | NANG-CAP mục 3 việc 6 | `evaluation/pilot-*.md`, bộ tham chiếu mới nếu đủ dữ liệu | Ít nhất 8 người, mỗi người 4 tác vụ qua ứng dụng mới; bảng kết quả có tử số, mẫu số, theo từng người; nhãn tác vụ giữ ngoài hệ thống |
| **B5** Thẻ mô hình và rà tuyên bố | B | M3 | B1, B4 | Slide và video nháp | `evaluation/model-card.md` | Mọi câu về AI trên slide có số đo hoặc bị sửa; nêu rõ nguồn bộ tham chiếu |
| **C0** Hệ thiết kế và khung | C | M0 | — | Mục 7, `web/style.css` hiện có | `web/styles/*`, `web/index.html`, `src/router.js` | Bảng màu, cỡ chữ, nút, thẻ, ô nhập, thanh dưới, nhãn sandbox; chuyển màn bằng hash; không cuộn ngang ở 320 px |
| **C1** Màn xác thực | C | M1 | C0, A0 | Mục 6.2 | `screens/login.js`, `register.js` | Báo lỗi tại ô; hiện trạng thái khóa tạm và thời gian còn lại; "Dùng thử ngay" vào trang chủ trong một chạm; lời nhắc không dùng mật khẩu thật |
| **C2** Trang chủ | C | M1 | C0, A4 | Mục 7 | `screens/home.js` | Số dư đúng với API; ẩn/hiện số dư; năm giao dịch gần nhất; tải lại giữ phiên |
| **C3** Luồng chuyển tiền | C | M1→M2 | C0, A5 | Mục 6.4, 7; `web/app.js` hiện có | `screens/transfer.js`, `review.js`, `result.js`, `telemetry.js` | Đủ năm bước; đo thao tác cho ra cùng bốn số đo như bản cũ trên cùng kịch bản; bước hỏi thêm giữ ba nút trả lời; mất mạng giữa chừng không báo thành công giả |
| **C4** Lịch sử và sao kê | C | M2 | A4 | Mục 7 | `screens/history.js` | Lọc, tìm, cuộn tải thêm; chi tiết giao dịch có mã, thời điểm, số dư sau |
| **C5** Danh bạ, nạp thử, thông báo, cài đặt | C | M2 | A7 | Mục 7 | Bốn màn tương ứng | Mỗi màn đi hết đường chính và một đường lỗi; huy hiệu thông báo cập nhật trong 15 giây |
| **C6** Bàn chuyên viên | C | M2 | B3 | Mục 7 | `screens/analyst.js` | Mở ca trong hai chạm ở 320 px; đọc được dòng thời gian và câu trả lời người gửi |
| **C7** Kiểm thử giao diện và ảnh | C | M3 | C1–C6 | `scripts/public_invoice.py` | `e2e/bank.py`, ảnh màn hình cho hướng dẫn | Kịch bản: hai người dùng, chuyển cho nhau, một ca bị hỏi thêm rồi dừng, một ca rời ứng dụng 240 giây vẫn hoàn tất |

**Chạy song song được ngay từ đầu:** A0, A1, A2, C0. **Đường găng:** A0 → A3 và A4 → A5 → C3 → cổng G1.

## 10. Cách giao cho ba lane

Trước hết đưa tài liệu này và ba tệp `vai/*-bank.md` vào `main`, rồi B và C chạy `git merge main` ở thư mục của mình. Mỗi lane một cửa sổ PowerShell:

```powershell
$env:CODEX_HOME = "$env:USERPROFILE\.codex-accounts\business-01"; codex.cmd -m gpt-6-astra -c service_tier=fast -C 'D:\Momo contest' 'Doc NGAN-HANG-SO.md va vai/A-bank.md. Bat dau goi A0. Bao cao bang tieng Viet.'
```

```powershell
$env:CODEX_HOME = "$env:USERPROFILE\.codex-accounts\business-02"; codex.cmd -m gpt-6-astra -c service_tier=fast -C 'D:\Momo contest-ai' 'Doc NGAN-HANG-SO.md va vai/B-bank.md. Bat dau goi B2. Bao cao bang tieng Viet.'
```

```powershell
$env:CODEX_HOME = "$env:USERPROFILE\.codex-accounts\business-03"; codex.cmd -m gpt-6-astra -c service_tier=fast -C 'D:\Momo contest-web' 'Doc NGAN-HANG-SO.md va vai/C-bank.md. Bat dau goi C0. Bao cao bang tieng Viet.'
```

Tài khoản Codex mặc định đang hết hạn mức. Nếu được nạp lại, dùng nó làm lane thứ tư chỉ đọc và kiểm: chạy danh sách 6.5 và rà mã sau mỗi cổng, không sửa tệp của lane khác. Cần kiểm hạn mức của ba lane business trước khi bắt đầu, vì khối lượng này lớn hơn mọi lượt trước.

## 11. Rủi ro đã biết

| Rủi ro | Dấu hiệu sớm | Cách xử lý |
|---|---|---|
| Không kịp G1 | 12:00 ngày 01/12 chưa đăng nhập được trên URL mới | Cắt OTP, danh bạ, thông báo khỏi bản nộp; hoặc dừng theo mục 8 |
| Nền tảng không chịu được băm đủ mạnh | A1 đo vượt giới hạn CPU | Rơi về PBKDF2 và ghi rõ; không tự viết thuật toán băm |
| Người thử dùng mật khẩu thật | — | Lời nhắc ở màn đăng ký, không thu email hay số điện thoại, "Dùng thử ngay" là lựa chọn đầu tiên |
| BGK khó vào hơn bản cũ | Người ngoài đội mất quá 30 giây để tới màn chuyển tiền | Giữ "Dùng thử ngay" một chạm; hướng dẫn một trang có sẵn tài khoản dùng thử |
| Giống ngân hàng thật đến mức gây hiểu nhầm | — | Nhãn sandbox ở mọi màn, tên miền và thương hiệu riêng, không dùng tài sản của bên thứ ba |
| Thí điểm bị bỏ vì dồn sức làm giao diện | 14:00 ngày 01/12 chưa có lịch hẹn người thử | Trưởng nhóm giữ B4 ngoài phạm vi cắt giảm |
