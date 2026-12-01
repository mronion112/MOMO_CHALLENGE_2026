# TechIn Bank

[Mở ví thử và bàn chuyên viên](https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/)

[Mở TechIn Bank sandbox](https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/bank.html) · [Trung tâm giám sát](https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/console.html) · [Hướng dẫn buổi tấn công thử](TAN-CONG-THU.md)

| Cần tìm | Ở đâu |
|---|---|
| Lược đồ cơ sở dữ liệu | [`drizzle/`](drizzle/): `0000_init` (ví v1), `0001_bank`, `0002_expiry`, `0003_phase2`, áp theo thứ tự trong `meta/_journal.json` |
| Hợp đồng API | [`contracts/v1.md`](contracts/v1.md), [`contracts/v2.md`](contracts/v2.md) |
| Backend | [`api/`](api/) (Worker chuẩn Fetch, D1), luật rủi ro ở [`risk/`](risk/) và [`api/v2/risk-facts.js`](api/v2/risk-facts.js) |
| Giao diện | [`web/src/`](web/src/) (khách hàng), [`web/console/`](web/console/) (chuyên viên), [`web/styles/`](web/styles/) |
| Kiểm thử và tấn công thử | [`scripts/`](scripts/), [`e2e/`](e2e/); GitHub Actions chạy toàn bộ ở [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| Kế hoạch và thiết kế | [KE-HOACH.md](KE-HOACH.md), [NGAN-HANG-SO.md](NGAN-HANG-SO.md), [GIAI-DOAN-2.md](GIAI-DOAN-2.md), [PHAT-HIEN-BAT-THUONG.md](PHAT-HIEN-BAT-THUONG.md) |

[Tải APK Android 0.2.1](https://github.com/giaminhh041223/nhip-an-android-downloads/releases/download/v0.2.1/TechIn-Bank-0.2.1.apk) · [Bản Android sáu bước, hợp đồng tích hợp và lịch làm việc tới 02/12](android/README.md)

Mỗi trình duyệt được cấp một ví riêng với 20.000.000 đồng mô phỏng. Chọn người nhận, nhập số tiền rồi xem lại. Chuyển 6.000.000 đồng cho người nhận mới sẽ yêu cầu kiểm tra thêm theo chính sách ngữ cảnh. Chọn dừng để giữ lệnh, sau đó mở bàn chuyên viên để tra cùng mã ca và so sánh ba chính sách. Ví dùng người nhận hư cấu. Tùy chọn ghi số đo thao tác mặc định tắt.

## Thử ca tra hóa đơn trên điện thoại

Bật đồng ý chia sẻ số tổng hợp, chọn **Học phí** và **2.000.000 ₫**, rồi chọn **Xem lại giao dịch**. Mở **Tra hóa đơn mẫu**, đối chiếu và quay lại để xác nhận. Ở **Bàn chuyên viên**, mở đúng mã ca để so ba chính sách. Khi muốn thử trường hợp rời ví, chuyển sang ứng dụng khác ngay ở bước xem lại rồi quay lại xác nhận. Ví chỉ thấy trang của mình mất hiển thị.

Quyết định trên ví dùng mô hình k-NN bốn số đo và ngữ cảnh. Phương án theo bước chỉ chạy đối chiếu và dùng thêm các khoảng nghỉ khi nhập số tiền và xem lại. Nếu thiếu dữ liệu theo bước, cột thứ ba hiển thị lại kết quả hiện hành. [Hợp đồng đo và chấm điểm](contracts/phase.md)

Trong phép thử trước khi sửa (chính sách v2), trên Chromium mô phỏng Pixel 7, giữ nguyên người nhận mới và số tiền 2 triệu đồng, hai lượt tra hóa đơn mẫu 15 và 240 giây đều hoàn tất. Khi mô phỏng sự kiện trang bị ẩn để tra ở ngoài, 15 giây cho tiếp tục, còn 240 giây khiến chính sách v2 hỏi nhầm. Phương án theo bước cho tiếp tục cả hai. Một phiên mô phỏng được hướng dẫn có cùng 240 giây ẩn cộng với hai khoảng nghỉ khi nhập số tiền và một khoảng nghỉ khi xem lại được cả hai chính sách đề nghị xác minh. Một phiên được hướng dẫn với các thao tác thông thường vẫn lọt qua. Đây là kiểm thử kỹ thuật dùng đồng hồ giả lập, chưa có người thử hoặc tỷ lệ hiệu quả thực tế.

Bản web dành cho BGK chạy chính sách `illustrative-policy-v4:combined`. Với ngữ cảnh người nhận và số tiền, quyết định giữ nguyên như v3.1 và đồng bộ với APK 0.2.0; v4 thêm một luật: tài khoản nhận nằm trong danh sách cảnh báo mô phỏng thì luôn hỏi thêm. Khi người nhận mới và số tiền thuộc dải trung bình, việc rời ví chỉ dẫn đến xác minh nếu điểm thao tác vẫn vượt ngưỡng sau khi bỏ cả hai số đo rời ví. Kết quả theo khoảng nghỉ xuất hiện riêng trên bàn chuyên viên. Mỗi trình duyệt được cấp một phiên thử, không cần tài khoản.

Để tái chạy ca public, dùng Python có thư viện `websockets` 16 và Chromium. Từ thư mục dự án, chạy `python scripts/public_invoice.py --chrome "<đường dẫn Chromium>" --url https://nhip-an-bgk.minh-nguyen-5105.chatgpt.site`. Bài thử mở một hồ sơ trình duyệt mới ở kích thước 412 × 915, chuyển sang tab hóa đơn mẫu trong 240 giây thực rồi kiểm tra quyết định, số dư và kết quả trên bàn chuyên viên. Bài thử cũng kiểm tra lệnh 6 triệu khi tắt đo thao tác.

Lượt kiểm tra công khai ngày 30/11/2026 ghi nhận một lần rời ví. Trình duyệt đo 240.063 ms và ví gửi 240.066 ms. Giao dịch 2 triệu hoàn tất, số dư còn 18 triệu và bàn chuyên viên ghi “Cho tiếp tục”. Lệnh tiếp theo 6 triệu được giữ khi người thử tắt đo, số dư vẫn là 18 triệu. Đây là kết quả trên trình duyệt mô phỏng kích thước điện thoại.

## Chạy trên máy

Dùng Node.js 24 và npm. Lần lượt chạy:

```sh
npm ci
npm run build
node risk/test.mjs
node evaluation/phase.mjs
node scripts/smoke.mjs
node scripts/dev.mjs
```

Mở `http://127.0.0.1:8787`. Máy chủ phát triển dùng SQLite trong bộ nhớ. Bản trực tuyến đóng gói giao diện và Worker vào một mô-đun, lưu trạng thái bằng D1. Lược đồ và migration ở `drizzle/`. Hợp đồng API, cookie phiên và khóa chống lặp nằm trong [hợp đồng v1](contracts/v1.md).

## Red-team benchmark cục bộ

Generator và benchmark dùng scenario tổng hợp, seed cố định, không gọi dịch vụ bên ngoài. Benchmark mặc định tạo 10.000 episode và chấm trực tiếp engine hiện tại; verify/step_up là hành động phát hiện hoặc yêu cầu thêm bước, còn hold/block mới được tính là chặn cứng. Hướng dẫn và phương pháp đo ở [evaluation/redteam-benchmark.md](evaluation/redteam-benchmark.md).

Lệnh chạy:

    node scripts/redteam-batch.mjs --episodes 10000 --seed 20261201
    node scripts/benchmark-redteam.mjs --episodes 10000 --seed 20261201 --api-integration
    node e2e/redteam-live-demo.mjs --scenario account-takeover --headed --keep-open

Có thể thay family bằng automation, account-takeover, benign, hoặc một ID kịch bản; điều chỉnh users, beneficiaries, intensity, time-scale, device-state, session-state. Demo mở hai tab UI thật, dùng SQLite bộ nhớ mới, và lưu ảnh cùng demo-evidence.json dưới evaluation/results/live-demo/. Chọn trình duyệt bằng BROWSER_PATH nếu không dò được Chromium, Chrome hoặc Edge tự động. Ví dụ demo: scenario normal (benign cũng được chấp nhận) và false-positive.

Kết quả lần chạy tối ưu ngày 01/12/2026, giới hạn benchmark và ảnh UI takeover ở [báo cáo benchmark MVP](REPORT-BENCHMARK-2026-12-01.md); [index JSON/CSV/Markdown theo lần chạy](evaluation/results/README.md) chỉ rõ artifact chuẩn và các lần chạy lịch sử. Hướng dẫn phương pháp ở [evaluation/redteam-benchmark.md](evaluation/redteam-benchmark.md).

## Ngân hàng số sandbox

Giao diện `/bank.html` đã nối API v2 thật: đăng ký/khách/đăng nhập, sao kê, chuyển tiền PIN/OTP, danh bạ, thông báo, vay, hóa đơn, khóa khẩn cấp và báo lừa đảo. Chuyên viên dùng ứng dụng riêng ở `/console.html`. Dùng **Node.js 24**, chạy `npm ci`, `npm run build`, rồi `node scripts/dev.mjs`. Mở `http://localhost:8787/bank.html` hoặc `http://127.0.0.1:8787/bank.html`. DB nằm trong bộ nhớ và mất khi tắt máy chủ. Dev in tên chuyên viên mẫu `chuyenvien`; đăng ký tên đó ở `/console.html` kèm mã mời mà dev in ra lúc khởi động. OTP mô phỏng nằm trong hộp thư của chính người gửi. [Hợp đồng v2](contracts/v2.md)

| Biến môi trường | Ý nghĩa |
|---|---|
| `BANK_SECRET` | Khóa ngẫu nhiên mật mã dài ít nhất 32 ký tự, bảo vệ đối chiếu retry và tái sinh OTP. Dev tự sinh nếu thiếu. DB lâu dài phải dùng secret ổn định, không lưu trong mã nguồn/log; chưa có keyring để xoay khóa. |
| `PBKDF2_ITERATIONS` | Số vòng băm password/PIN, mặc định `100000`; xác thực đúng sẽ cập nhật hash theo cấu hình. |
| `ANALYST_USERS` | Danh sách username chuyên viên, ngăn bằng dấu phẩy, không phân biệt hoa/thường. Dev mặc định `chuyenvien`; triển khai phải chỉ định các tài khoản do đội kiểm soát. |
| `ANALYST_INVITE` | Mã mời bắt buộc khi đăng ký một tên nằm trong `ANALYST_USERS`. Chưa đặt thì không ai đăng ký được chuyên viên. Dev tự sinh và in ra lúc khởi động. |

Password/PIN dùng PBKDF2-HMAC-SHA256, salt ngẫu nhiên 16 byte. Mặc định **100.000 vòng, dưới khuyến nghị 600.000 vòng của [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2)**: sandbox ưu tiên độ trễ và ngân sách CPU khi thử đông người, trong khi chưa có benchmark trên nền tảng triển khai. Đây là đánh đổi của bản thử; trước triển khai cần đo bằng `node scripts/bench-hash.mjs` và trên Worker thực, rồi cấu hình số vòng/ngân sách CPU phù hợp. Không suy CPU Worker từ phép đo máy cá nhân.

Chạy kiểm thử sau mỗi thay đổi (HTTP check tự mở cổng trống và đóng máy chủ):

```sh
npm run build
node scripts/smoke.mjs
node risk/test.mjs
node risk/engine.test.mjs
node scripts/schema-check.mjs
node scripts/smoke-v2.mjs
node scripts/http-check.mjs
node e2e/bank-api.mjs
node e2e/bank-passive.mjs
node web/console/check.mjs
node android/qa/check.mjs
node scripts/redteam.mjs
```

`node scripts/redteam.mjs` dùng DB riêng và đồng hồ ảo để chạy 15 ca tấn công, 4 ca lành tính. Để đánh qua HTTP: giữ dev server chạy ở cửa sổ khác rồi dùng `node scripts/redteam.mjs --url http://127.0.0.1:8787`; thay URL bằng origin sandbox của đội khi thử triển khai. Chế độ `--url` tạo dữ liệu trên máy chủ đích, chờ thời gian thực nên mất vài phút; `--only 4,6` chọn ca. Chỉ chạy trên sandbox được phép thử.

Khi triển khai: build lại `dist/server/index.js`, gắn D1 binding `DB`, áp migration theo thứ tự `0000_init.sql` → `0001_bank.sql` → `0002_expiry.sql` → `0003_phase2.sql` (DB đã có các bản trước chỉ áp bản còn thiếu), đặt `BANK_SECRET`, `ANALYST_USERS`, `ANALYST_INVITE` và phục vụ cùng origin qua HTTPS. Giữ riêng hai `Set-Cookie`, không cache JSON v2; cookie dùng HttpOnly/SameSite=Lax/Path=/ và Secure trên HTTPS. Dùng IP từ proxy tin cậy cho hạn mức; dev chỉ nghe loopback. Cấp trước tài khoản chuyên viên được bảo vệ trước khi mở đăng ký công khai: allowlist username tự nó không ngăn người khác đăng ký chiếm tên. Bản đang chạy: https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site, triển khai ngày 01/12 thành một site riêng; địa chỉ `nhip-an-bgk` của ví v1 không đổi.

Mỗi lần tạo phiên mới, một batch dọn phiên/khách/OTP hết hạn và bản ghi chống lặp, giới hạn tần suất quá 24 giờ. Xóa danh tính, PIN, danh bạ, thông báo, audit riêng và lệnh chưa ghi sổ có thể xóa của khách; tài khoản cần cho lịch sử đối ứng chuyển sang chủ hệ thống vô danh, đóng băng và không thể đăng nhập. Giữ nguyên cả hai vế sổ cái cùng audit của tài khoản còn sống. Lookup vẫn xác nhận tên khi nhập đúng số tài khoản; lookup/tạo lệnh/lưu người nhận dùng chung hạn mức 30 lượt/phút/người để giảm dò số, không cam kết che sự tồn tại của số hợp lệ.

## Dữ liệu và công cụ

Đã đánh giá offline nhịp gõ trên dữ liệu smartphone công khai của 110 người, với 64 người dành riêng cho test. Các mô hình chỉ dùng nhịp gõ đầu phiên có AUROC 0,492–0,500 để phân biệt hai điều kiện gõ trên nhóm này. Đây là thí nghiệm riêng về áp lực thời gian. [Khảo sát, kết quả và cách chạy lại](evaluation/public-data-survey.md)

Mô hình k-NN so bốn đặc trưng với các phiên minh họa do đội xây dựng. Bộ tham chiếu hiện có 12 dòng tổng hợp và 0 người tham gia nghiên cứu. Các kiểm thử kỹ thuật xác nhận luồng ra quyết định và trạng thái ví. Đánh giá khả năng phát hiện lừa đảo thực tế cần bộ dữ liệu và người thử độc lập.

Giao diện dùng HTML, CSS và JavaScript. Backend dùng chuẩn Fetch của Cloudflare Workers, D1 và SQL. Công cụ build dùng esbuild (MIT), runtime phát triển dùng Node.js và SQLite. Phiên bản phụ thuộc nằm trong `package-lock.json`. Đội dùng Codex CLI Business cho đặc tả, mô hình, giao diện, backend và kiểm thử, cùng Codex desktop để điều phối và xuất bản qua Sites. [Nguồn nghiên cứu tham khảo](KHAO-SAT-QUOC-TE.md)
