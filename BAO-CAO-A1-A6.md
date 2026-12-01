# Bàn giao business-01 / vai A — 01/12/2026

Đã giao A2, bổ sung lược đồ, A1, A3, A4, A5, A6 và hai endpoint sandbox trên main. Không commit, không chạy git ghi, không triển khai công khai. Backend chạy được bằng bản dựng và máy chủ dev; giao diện bank của lane C vẫn là mock.

> Đây là ảnh chụp trạng thái lane A tại thời điểm bàn giao, trước khi ghép giao diện và thêm benchmark red-team. Không dùng câu “giao diện bank vẫn là mock” làm mô tả hiện trạng. Kết quả local mới nhất nằm trong [REPORT-MVP.md](REPORT-MVP.md) và [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md).

## Tệp nguồn

| Nhóm | Tệp |
|---|---|
| Tách v1 | `api/worker.js`, `api/lib/http.js`, `api/lib/idempotency.js`, `api/lib/evaluate.js` |
| Auth/mật mã/hỗ trợ | `api/v2/password.js`, `api/v2/auth.js`, `api/v2/common.js`, `api/v2/common-passwords.js` |
| API v2 | `api/v2/router.js`, `api/v2/accounts.js`, `api/v2/transfers.js`, `api/v2/sandbox.js` |
| Lược đồ/hợp đồng | `drizzle/0001_bank.sql`, `contracts/v2.md` |
| Build/dev/kiểm thử | `scripts/build.mjs`, `scripts/dev.mjs`, `scripts/bench-hash.mjs`, `scripts/schema-check.mjs`, `scripts/smoke-v2.mjs` |
| Tài liệu | `README.md`, `BAO-CAO-A1-A6.md` |

`dist/server/index.js` và `dist/server/package.json` được tái tạo bởi build. Không sửa `risk/`, `api/v2/risk-facts.js`, `web/`, `evaluation/public-data-survey.md` hoặc `output/`. Hai mục cuối có thay đổi có sẵn trong workspace, không thuộc bàn giao này. Tệp chuyển tiếp stdio tạm dùng cho Android QA đã xóa.

## Bằng chứng

| Lệnh bắt buộc | Kết quả cuối |
|---|---|
| `npm run build` | PASS; sandbox Windows chặn pipe của esbuild API, fallback dùng chính esbuild CLI đã cài, stdio kế thừa |
| `node scripts/smoke.mjs` | PASS; v1 giữ hành vi, phân quyền, chống lặp và snapshot |
| `node risk/test.mjs` | PASS |
| `node risk/engine.test.mjs` | PASS |
| `node scripts/schema-check.mjs` | PASS; thêm kiểm restriction, risk JSON hợp lệ/ghi một lần/bất biến, chỉ nâng OTP khi draft |
| `node scripts/smoke-v2.mjs` | PASS; tổng debit = credit = **852.124.024 đồng mô phỏng** |
| `node android/qa/check.mjs` | Lần trực tiếp lỗi `spawnSync javac EPERM` do sandbox; chạy lại cùng lệnh với NODE_OPTIONS nạp bộ chuyển stdio qua tệp tạm: PASS **135/135**, cả kiểm sáu bước/native. Không sửa mã Android |

Smoke v2 dùng localDb và bản dựng thật, kiểm đăng ký, device cookie, cách ly tài khoản/lệnh/hộp OTP, chuyển hai chiều, sao kê đủ bảy tham số, phân trang, topup và lookup limits, hai confirm đồng thời, audit một lần, hold chạy đua confirm, PIN sai năm lần, OTP sai/hết hạn/hết lượt/cross-transfer/đã dùng, năm mức rủi ro, block→423, lỗi gatherFacts→held không ghi sổ, hạn mức chuyển 200 triệu, đổi bí mật/thu hồi phiên/idle timeout, bí mật không lưu rõ, cân sổ và FK.

Kiểm HTTP localhost thật qua `scripts/dev.mjs` cũng PASS: hai Set-Cookie riêng, tạo hai khách, cấp OTP, chờ thật 1.700 ms, chuyển 2 triệu và bên nhận có số dư 22 triệu. Smoke tự động dùng đồng hồ máy chủ điều khiển được để kiểm TTL/nhịp nhanh; không sửa timestamp giao dịch hay chèn facts giả.

`node scripts/bench-hash.mjs`: kiểm đúng/sai/needsRehash PASS. Hai lượt đo tại máy Windows/Node 24.14.1: 100.000 vòng 25,46–49,16 ms (CPU 31–63 ms); 600.000 vòng 70,64–86,63 ms (CPU 62–94 ms). Đây là phép đo đơn, chưa phải benchmark nền tảng triển khai.

## Khác A0/kế hoạch và lý do

1. Theo yêu cầu đợt này, `risk_json`, `restricted_until`, thang năm hành động và các trường phản hồi risk/requirements/restrictedUntil thay thế luồng A0 chỉ dựa vào assessment. Contract đã cập nhật cả kiểu và ví dụ. `risk_json` chỉ ghi lúc rời draft, không bổ sung sau đó; topup và hold/cancel trước confirm giữ NULL.
2. A0 cấm sửa otp_required; nay chỉ cho 0→1 khi vẫn draft để step_up hoạt động. Step_up chưa qua OTP chỉ ghi audit, không đóng snapshot. OTP hợp lệ của chính lệnh đủ đáp ứng step_up, nhưng không bỏ qua verify/hold/block.
3. A0 quy định PIN sai thứ năm trả 401, chỉ `{error}`. Theo chỉ đạo mới: lần năm trả 423, thêm remainingAttempts/lockedUntil; lỗi restriction có restrictedUntil. v1 không đổi. Retry-After tính theo thời gian còn lại.
4. Hạn mức chuyển đã chốt 200 triệu/ngày Asia/Ho_Chi_Minh, kiểm trong batch ở confirm và respond verified; A0 chưa chốt con số. Hạn mức topup tính cả 20 triệu khởi tạo.
5. Không thêm sessions.client_hash như bản kế hoạch PHAT-HIEN-BAT-THUONG: yêu cầu mới dùng cookie thiết bị và audit `{client}`. `risk-facts.js:42` đọc risk_json đã khớp cột mới; dòng 35 đếm phiên theo expires_at, khớp việc expires_at được cập nhật theo idle timeout. Không phát hiện sai tên cột/lược đồ còn lại; không cần sửa tệp của người điều phối.
6. A1 đo PBKDF2 trên máy theo phạm vi giao lần này; chưa đo Argon2/scrypt hay Worker và chưa triển khai. Giữ mặc định 100.000, ghi rõ dưới mức 600.000 nêu trong kế hoạch. Denylist 200 mục chọn tay gồm mật khẩu phổ biến/biến thể, không tuyên bố top 200 theo khảo sát. Giới hạn password tối đa 256 đơn vị UTF-16 để chặn input quá dài.
7. BANK_SECRET ngoài DB bảo vệ HMAC chống lặp và OTP; không làm pepper cho password/PIN (pepper là tùy chọn trong kế hoạch). Khóa cần giữ nguyên suốt vòng đời DB vì chưa có keyring. OTP tái sinh từ user/transfer/expiry; cấp lại cùng mili giây hoặc đua đổi challenge trả 409 để thử khóa mới, giữ TTL đúng 120.000 ms và không tái cấp cùng challenge.
8. Thêm `common.js`, `common-passwords.js`, tái dùng featuresInput/validateAssessment từ thư viện evaluate để tránh nhân bản kiểm dữ liệu. Sửa dev để truyền BANK_SECRET/PBKDF2 và giữ hai Set-Cookie riêng; build có fallback CLI cho hạn chế pipe Windows. Không thêm npm dependency.
9. Confirm sau completed trả snapshot theo v1 mục 6, kể cả request có OTP đã dùng; không tiêu thụ OTP hoặc ghi sổ lần nữa. OTP cũ bị từ chối ở challenge hết hạn/đã dùng và lệnh khác. Đây là giữ quy tắc replay, không mở đường tái dùng mã.

## Việc cần phối hợp

Claude Fable kiểm và commit các tệp bàn giao. Khi dùng DB lâu dài, cấp binding BANK_SECRET ngẫu nhiên ít nhất 32 ký tự và PBKDF2_ITERATIONS; áp bản 0001 mới trên DB mới (không chạy lại trên DB A0). Lane C nối adapter theo contract mới. A7 (danh bạ/API thông báo), B3 (bàn chuyên viên), đo nền tảng và triển khai vẫn là lượt tiếp theo, ngoài gói đã giao.
