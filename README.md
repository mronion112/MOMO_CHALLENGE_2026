# Nhịp An

[Mở ví thử và bàn chuyên viên](https://nhip-an-bgk.minh-nguyen-5105.chatgpt.site)

[Tải APK Android 0.2.0](https://github.com/giaminhh041223/nhip-an-android-downloads/releases/download/v0.2.0/Nhip-An-0.2.0.apk) · [Bản Android sáu bước, hợp đồng tích hợp và lịch làm việc tới 02/12](android/README.md)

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

## Backend ngân hàng v2 (A1–A6, chưa triển khai công khai)

`npm run build` đóng gói `/v2/*` cùng `/v1/*` và các tệp tĩnh. Router v2 đã có auth, tài khoản/sao kê, nạp thử, chuyển tiền với PIN/OTP và thang rủi ro, directory/otp-inbox. `/bank.html` hiện vẫn dùng adapter mock của lane C; cần nối adapter sang [hợp đồng v2](contracts/v2.md). API danh bạ, thông báo và bàn chuyên viên thuộc lượt tiếp theo.

Binding bắt buộc khi dùng DB lâu dài: `DB` và `BANK_SECRET` (ít nhất 32 ký tự, tạo bằng bộ sinh ngẫu nhiên mật mã, lưu trong secret của nền tảng). Giữ BANK_SECRET ổn định suốt vòng đời DB: nó bảo vệ đối chiếu retry và tái sinh OTP, chưa có keyring để xoay khóa. Không ghi khóa vào mã nguồn, DB hoặc log. `scripts/dev.mjs` dùng DB trong bộ nhớ và sinh khóa ngẫu nhiên chỉ sống trong tiến trình; có thể truyền BANK_SECRET qua môi trường. Máy chủ dev trả riêng cả hai Set-Cookie của v2.

Password/PIN dùng Web Crypto PBKDF2-HMAC-SHA256, salt 16 byte, PHC có phiên bản. `PBKDF2_ITERATIONS` mặc định **100.000, dưới mức 600.000 vòng OWASP được nêu trong kế hoạch**. Chưa có phép đo trên nền tảng triển khai; không suy số CPU Worker từ máy này. Đổi số vòng sẽ rehash password khi login đúng và PIN khi confirm đúng. Denylist 200 mục chọn tay (mật khẩu phổ biến và biến thể), không phải bảng top 200 từ khảo sát.

Phép đo đơn tại máy Windows / Node 24.14.1 bằng `node scripts/bench-hash.mjs` ngày 01/12/2026:

| Vòng | Thời gian thực | CPU tiến trình |
|---|---:|---:|
| 100.000 | 25,46 ms | 31,00 ms |
| 600.000 | 70,64 ms | 62,00 ms |

Kiểm tra: `node scripts/smoke-v2.mjs`, `node scripts/schema-check.mjs`, `node risk/engine.test.mjs` bên cạnh smoke v1 và Android QA. Smoke v2 chạy bản dựng thật với localDb, điều khiển đồng hồ máy chủ để kiểm TTL/nhịp nhanh mà không sửa dữ kiện trong DB; mỗi mức continue/step_up/verify/hold/block có ca riêng. Cuối bài kiểm tổng nợ bằng tổng có, không có bút toán ở lệnh chưa completed. Trên sandbox Windows chặn pipe của Node, build tự dùng CLI esbuild đã cài với stdio kế thừa; không thêm phụ thuộc.

Migration `drizzle/0001_bank.sql` đã sửa trực tiếp vì chưa triển khai: thêm risk_json bất biến sau draft, restricted_until thay đổi được, cho nâng yêu cầu OTP khi draft. Áp theo thứ tự 0000 rồi 0001 trên DB mới; không áp lại 0001 vào DB local đã dùng bản A0. Dùng DB mới cho thử nghiệm này, không xóa DB v1. Chưa phát hành hay đổi URL công khai.

## Dữ liệu và công cụ

Đã đánh giá offline nhịp gõ trên dữ liệu smartphone công khai của 110 người, với 64 người dành riêng cho test. Các mô hình chỉ dùng nhịp gõ đầu phiên có AUROC 0,492–0,500 để phân biệt hai điều kiện gõ trên nhóm này. Đây là thí nghiệm riêng về áp lực thời gian. [Khảo sát, kết quả và cách chạy lại](evaluation/public-data-survey.md)

Mô hình k-NN so bốn đặc trưng với các phiên minh họa do đội xây dựng. Bộ tham chiếu hiện có 12 dòng tổng hợp và 0 người tham gia nghiên cứu. Các kiểm thử kỹ thuật xác nhận luồng ra quyết định và trạng thái ví. Đánh giá khả năng phát hiện lừa đảo thực tế cần bộ dữ liệu và người thử độc lập.

Giao diện dùng HTML, CSS và JavaScript. Backend dùng chuẩn Fetch của Cloudflare Workers, D1 và SQL. Công cụ build dùng esbuild (MIT), runtime phát triển dùng Node.js và SQLite. Phiên bản phụ thuộc nằm trong `package-lock.json`. Đội dùng Codex CLI Business cho đặc tả, mô hình, giao diện, backend và kiểm thử, cùng Codex desktop để điều phối và xuất bản qua Sites. [Nguồn nghiên cứu tham khảo](KHAO-SAT-QUOC-TE.md)
