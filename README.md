# TechIn Bank

Ngân hàng số sandbox có **một nhịp kiểm tra ngay trước khi tiền rời tài khoản**. Máy chủ chấm rủi ro từng lệnh chuyển bằng các dữ kiện do chính nó ghi nhận (sổ cái, phiên đăng nhập, thiết bị, lịch sử, báo cáo lừa đảo), rồi chọn một trong năm hành động: cho chuyển, thêm OTP, hỏi xác minh, giữ lệnh hoặc tạm khóa. Khách hàng thấy lý do bằng lời thường; chuyên viên thấy điểm, mã luật và dòng thời gian của từng ca trên Trung tâm giám sát.

Đội **HackWithUs** · MoMo Tech Contest 2026 · Chủ đề chính: Chống lừa đảo · Chủ đề bổ trợ: An ninh mạng. Mọi tiền, tài khoản và người nhận đều là dữ liệu mô phỏng.

## Dùng thử trực tuyến

| Thành phần | Địa chỉ | Truy cập |
|---|---|---|
| Ứng dụng khách hàng | https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/bank.html | Bấm **Dùng thử ngay**: tài khoản 20.000.000 ₫, PIN hiện trên màn hình, OTP hiện trong "Hộp OTP mô phỏng" |
| Trung tâm giám sát | https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/console.html | Tài khoản chuyên viên ghi trong tệp Hướng dẫn sử dụng (PDF) nộp cùng bài |
| Ví thử 6 bước (v1) | https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/ | Không cần tài khoản |
| APK Android 0.2.1 | https://github.com/giaminhh041223/nhip-an-android-downloads/releases/download/v0.2.1/TechIn-Bank-0.2.1.apk | Android 6.0 trở lên, ký debug |

Mã nguồn: https://github.com/mronion112/MOMO_CHALLENGE_2026

## Chạy trên máy

Yêu cầu: **Node.js 24** và npm. Không cần cơ sở dữ liệu ngoài; máy chủ phát triển dùng SQLite trong bộ nhớ (`node:sqlite`).

```sh
npm ci
npm run build
node scripts/dev.mjs
```

- Mở http://localhost:8787/bank.html (khách hàng) và http://localhost:8787/console.html (chuyên viên).
- Khi khởi động, máy chủ in **mã mời chuyên viên**. Ở `/console.html`, chọn đăng ký với tên `chuyenvien`, nhập mã mời và tự đặt mật khẩu.
- Dữ liệu mất khi tắt máy chủ. Đặt `PORT` để đổi cổng.

Kiểm thử (GitHub Actions chạy đúng danh sách này ở [.github/workflows/ci.yml](.github/workflows/ci.yml)):

```sh
node scripts/smoke.mjs && node risk/test.mjs && node risk/engine.test.mjs && node android/qa/check.mjs
node scripts/schema-check.mjs && node scripts/smoke-v2.mjs && node scripts/http-check.mjs
node e2e/bank-api.mjs && node e2e/bank-passive.mjs && node web/console/check.mjs
node scripts/redteam.mjs && node scripts/benchmark-robustness.mjs --episodes 2000
```

Đánh giá và demo:

```sh
npm run benchmark:redteam -- --episodes 10000 --seed 20261201 --api-integration   # 10.000 episode, chấm engine và Worker local
npm run benchmark:robustness                                                       # độ bền + tập blind độc lập
npm run demo:redteam -- --scenario account-takeover --headed                       # demo trên giao diện thật (cần Chrome/Edge/Chromium; đặt BROWSER_PATH nếu không tự tìm thấy)
```

APK: cài Android SDK Platform 35 và Build Tools 34, đặt `ANDROID_HOME`, rồi chạy `gradlew assembleDebug` trong `android/` (Windows: `.\gradlew.bat assembleDebug`).

### Triển khai

Build tạo một mô-đun Worker chuẩn Fetch ở `dist/server/index.js`, đóng gói cả giao diện. Cần D1 binding `DB`, áp migration theo thứ tự `drizzle/0000_init.sql` → `0001_bank.sql` → `0002_expiry.sql` → `0003_phase2.sql`, phục vụ qua HTTPS cùng một origin.

| Biến môi trường | Ý nghĩa |
|---|---|
| `BANK_SECRET` | Khóa ngẫu nhiên ≥ 32 ký tự cho HMAC của OTP và khóa chống lặp. Giữ cố định suốt vòng đời DB. |
| `ANALYST_USERS` | Tên đăng nhập là chuyên viên, ngăn bằng dấu phẩy. |
| `ANALYST_INVITE` | Mã mời bắt buộc khi đăng ký tên chuyên viên; chưa đặt thì không ai đăng ký được. |
| `PBKDF2_ITERATIONS` | Số vòng băm mật khẩu và PIN, mặc định 100.000. |

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Giao diện khách hàng và chuyên viên | HTML, CSS, JavaScript ES module thuần, không framework; cài được lên màn hình chính (web manifest, icon PNG sinh lúc build) |
| Backend | Worker chuẩn Fetch API, cơ sở dữ liệu D1 (SQLite), SQL thuần; migration SQL trong `drizzle/` |
| Bộ máy rủi ro | JavaScript thuần: bảng điểm 32 luật có mã lý do + k-NN 4 đặc trưng thao tác (`risk/`) |
| Bảo mật | PBKDF2-HMAC-SHA256 (salt 16 byte) cho mật khẩu/PIN, OTP sinh và kiểm bằng HMAC, khóa chống lặp (Idempotency-Key), cookie HttpOnly/SameSite=Lax/Secure, phân vai chuyên viên bằng mã mời, hạn mức tần suất, nhật ký kiểm toán |
| Phát triển và kiểm thử | Node.js 24, `node:sqlite`, esbuild, `node:assert`, điều khiển Chrome/Edge qua DevTools Protocol, GitHub Actions |
| Android | Java, Android SDK (minSdk 23, targetSdk 34), Gradle 8.9 |
| Đánh giá offline | Python 3 với NumPy, SciPy, scikit-learn |
| Hosting | OpenAI Sites (Worker + D1) |

## Cấu trúc mã nguồn

| Thư mục | Nội dung |
|---|---|
| `api/` | Worker: `worker.js` (định tuyến, phục vụ giao diện), `v2/` (đăng ký, phiên, chuyển tiền, OTP, danh bạ, vay, hóa đơn, báo cáo, Trung tâm giám sát), `v2/risk-facts.js` (gom dữ kiện rủi ro) |
| `risk/` | `engine.js` (bảng điểm, thang hành động), `index.js` và `model.js` (k-NN và chính sách hành vi), kiểm thử |
| `web/` | `bank.html` + `src/` (ứng dụng khách hàng), `console.html` + `console/` (Trung tâm giám sát), `index.html` + `app.js` (ví thử v1), `styles/` |
| `drizzle/` | Lược đồ và migration SQL |
| `contracts/` | Hợp đồng API v1, v2 và hợp đồng tích hợp Android |
| `android/` | Ví thử Android 6 bước và bộ QA |
| `scripts/`, `e2e/` | Build, máy chủ phát triển, smoke test, kiểm thử API/giao diện, tấn công thử (15 kịch bản tấn công, 4 lành tính), benchmark |
| `evaluation/` | Bộ sinh kịch bản, tập blind độc lập, đo độ bền, thí nghiệm dữ liệu công khai, kết quả |

Tài liệu thiết kế và đánh giá: [PHAT-HIEN-BAT-THUONG.md](PHAT-HIEN-BAT-THUONG.md) (bảng luật, dữ kiện, giới hạn), [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md) (benchmark, độ bền, tập blind), [NGAN-HANG-SO.md](NGAN-HANG-SO.md) và [GIAI-DOAN-2.md](GIAI-DOAN-2.md) (kiến trúc ngân hàng số), [TAN-CONG-THU.md](TAN-CONG-THU.md) (hướng dẫn tấn công thử), [KHAO-SAT-QUOC-TE.md](KHAO-SAT-QUOC-TE.md) (nguồn nghiên cứu). Tài liệu quy trình của đội: [KE-HOACH.md](KE-HOACH.md), [CHAY-3-CLI.md](CHAY-3-CLI.md), `vai/`, `bat-dau.ps1`.

## Kết quả đánh giá

Toàn bộ là dữ liệu tổng hợp; chưa có người thử hoặc dữ liệu gian lận thật.

| Phép đo | Kết quả |
|---|---|
| Benchmark 10.000 episode, 46 family, chia dev / validation / locked theo family | Locked test toàn bộ: precision 100%, recall 49,94%, báo nhầm 0%. Các số 100% trong phạm vi rút gọn chỉ phản ánh độ phủ luật trên kịch bản do chính đội viết |
| Tập blind độc lập: 16 family do một lane AI soạn không được xem luật | Hỏi hoặc dừng 93,5% episode tấn công và 80,5% episode lành tính khó; ở mức giao dịch là 66,8% và 49,2% |
| Kiểm tra Worker local | 4/4: chiếm tài khoản bị chặn, giao dịch thường hoàn tất, retry và xác nhận đồng thời chỉ trừ tiền một lần |
| Độ trễ (máy local) | Engine p95 < 0,1 ms; Worker HTTP p95 khoảng 25–76 ms |

Kết quả tập blind cho thấy luật theo ngưỡng số tiền và thiết bị lạ chưa tách được lừa đảo với thanh toán lớn hợp lệ. Chi tiết, lệnh chạy lại và giới hạn ở [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md).

## Tài sản có sẵn

| Tài sản | Nguồn | Cách dùng |
|---|---|---|
| Bộ dữ liệu gõ phím CALM/STRESS của Sağbaş và cộng sự (110 người) | https://github.com/arifsagbas/stress_detection_dataset | Chỉ dùng offline trong `evaluation/public_pressure.py`; không đưa bản ghi gốc vào sản phẩm. Kho công khai chưa ghi giấy phép dữ liệu riêng |
| Tài liệu nghiên cứu và báo cáo công khai (EBA–ECB, Bộ Công an, MoMo, Adyen, Stripe, Lund/Trustly, Nottingham CeDEx…) | Liệt kê có liên kết trong [KHAO-SAT-QUOC-TE.md](KHAO-SAT-QUOC-TE.md) và [KE-HOACH.md](KE-HOACH.md) | Tham khảo khi thiết kế; không sao chép mã hay dữ liệu |

Không dùng ảnh, phông chữ, biểu tượng hay mẫu giao diện bên ngoài: biểu tượng là nét SVG tự vẽ trong `web/src/icons.js`, icon PNG sinh bằng mã trong `scripts/build.mjs`, ảnh QR hóa đơn của Android tạo từ chuỗi thử trong schema, phông chữ là phông hệ thống. Tên người, số tài khoản và người nhận đều hư cấu.

## Thư viện mã nguồn mở

| Thư viện | Giấy phép | Dùng ở |
|---|---|---|
| esbuild 0.28.2 (và gói nhị phân `@esbuild/*` theo nền tảng) | MIT | Đóng gói giao diện và Worker (`scripts/build.mjs`); phụ thuộc npm duy nhất |
| Node.js 24 (gồm `node:sqlite`) | MIT | Máy chủ phát triển, kiểm thử, benchmark |
| Gradle 8.9 và Android Gradle Plugin 8.7.3 | Apache 2.0 | Build APK |
| NumPy, SciPy, scikit-learn | BSD-3-Clause | Thí nghiệm dữ liệu công khai (offline) |
| websockets | BSD-3-Clause | Kiểm thử công khai qua DevTools Protocol (`scripts/public_invoice.py`) |

Ứng dụng web và Worker không có thư viện chạy kèm (runtime dependency).

## Công cụ AI đã dùng

| Công cụ | Việc đã làm |
|---|---|
| OpenAI Codex (CLI gói Business và ứng dụng desktop) | Viết đặc tả, backend, giao diện, kiểm thử, benchmark và tập blind theo từng lane; xuất bản lên OpenAI Sites qua plugin Sites |
| Anthropic Claude Code (ứng dụng Claude desktop, mô hình Claude Fable và Claude Opus) | Điều phối các lane, review mã, bộ máy rủi ro, phân tích benchmark và độ bền, sửa lỗi, build APK, tài liệu nộp bài |

Sản phẩm không gọi mô hình AI nào lúc chạy: mọi quyết định do bảng điểm luật và k-NN trong `risk/` đưa ra. Mọi thay đổi do AI tạo được đội rà soát và chạy kiểm thử trước khi đưa lên `main`.

## Giới hạn

- Trọng số luật đặt tay, chưa được hiệu chỉnh trên dữ liệu có nhãn thật; tập blind cho thấy tỷ lệ báo nhầm cao ở các ca lành tính khó.
- Lừa đảo dẫn dụ trên máy quen với số tiền vừa phải là điểm mù khi chỉ nhìn phía người gửi.
- OTP là mô phỏng và hiện ngay trong ứng dụng; không gửi SMS.
- PBKDF2 mặc định 100.000 vòng, thấp hơn khuyến nghị 600.000 vòng của OWASP, để giữ độ trễ của sandbox.
