# TechIn Bank Android · bàn giao tích hợp ngày 30/11/2026

Anh em làm phần mô phỏng có thể dùng ngay package `vn.nhipan.trial`, Activity `.WalletActivity` và [schema v1](../contracts/android-journey-v1.json). Ví khởi tạo 20 triệu đồng thử. Mọi xử lý Android diễn ra trên thiết bị. [Ví web và bàn chuyên viên](https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site/) là đường dùng thử trực tuyến cho giám khảo. Giao dịch tạo trên Android hiện chỉ có trong phiên Android.

## Handoff cho người tích hợp

1. Tải [APK thử 0.2.1](https://github.com/giaminhh041223/nhip-an-android-downloads/releases/download/v0.2.1/TechIn-Bank-0.2.1.apk) và cài trên Android từ API 23 hoặc mở thư mục `android/` bằng Android Studio và chạy app. Trên emulator trống có thể dùng `adb install -r app-debug.apk`. Khởi động bằng biểu tượng TechIn Bank hoặc `adb shell am start -n vn.nhipan.trial/.WalletActivity`.
2. Đi theo sáu bước trong bảng. Mỗi ID có tiền tố `vn.nhipan.trial:id/`. Schema chỉ rõ nút, ô nhập, màn kết thúc và lựa chọn khi được hỏi thêm. Tên tiếng Việt dùng để người thử đối chiếu.
3. Ví dùng QR học phí đóng gói sẵn và một nút xác thực mô phỏng. Không cần tài khoản, camera, sinh trắc học hay thông tin ngân hàng. Mỗi lượt mới mặc định tắt đo thao tác.

| Màn hình | ID thao tác chính |
|---|---|
| Ví TechIn Bank | `open_wallet` |
| Chuyển tiền | `choose_transfer` |
| Nhận diện mã QR | `use_sample_qr` |
| Nhập số tiền | `amount`, `review_amount` |
| Xác thực thử | `authenticate_trial` |
| Xem lại giao dịch | `open_invoice` và `close_invoice` nếu cần đối chiếu, sau đó `confirm_transfer` |

**Kiểm tra đầu tiên.** Bật đồng ý đo, chuyển học phí 2 triệu, mở hóa đơn ở bước cuối, quay lại và xác nhận. Lượt đã chạy trên emulator hoàn tất và hiện số liệu. Tạo lượt mới, giữ tùy chọn đo ở trạng thái tắt, nhập 6 triệu, xác nhận rồi chọn giữ lệnh. Số dư phải bằng trước lượt thứ hai. Cả hai lượt dùng cùng một người nhận mới.

## Điều gì tạo ra cảnh báo?

Khi người thử đồng ý, app đo thời gian hiển thị ở từng bước. Tại bước xem lại, bộ k-NN chấm bốn đại lượng gồm thời gian xem lại, số lần quay về sửa, số lần rời màn và tổng thời gian rời màn. App hỏi thêm khi số tiền trên 5 triệu cho người nhận mới, hoặc khi chuyển trên 500 nghìn đến 5 triệu cho người nhận mới và có bằng chứng thao tác khác thường. Trên Android 0.2.0, khi ví đã bị đưa xuống nền, cả điểm gốc và điểm tính lại sau khi đặt hai số đo rời ví về 0 đều phải vượt ngưỡng. Cách này giữ lại cảnh báo khi có thêm dấu hiệu trong ví như sửa đi sửa lại số tiền. Một người bị hướng dẫn mà chỉ rời ví để nghe điện thoại cũng có thể đi tiếp. Người dùng quyết định giữ hoặc tiếp tục. Mốc vận hành và 12 mẫu tham chiếu tự tạo chỉ phục vụ kiểm tra tích hợp.

Quy tắc thử cho chuỗi thao tác nhanh ghi nhận khi ít nhất ba trong năm bước từ chọn chuyển đến xem lại có tổng thời gian hiển thị dưới một giây mỗi bước. Cờ này xuất hiện trong số liệu đối chiếu và trọng số của nó trong quyết định hiện tại bằng 0. Với luồng QR này, người nhận luôn là người mới. App loại thời gian đọc hóa đơn nội bộ khỏi thời gian xem lại. Khi người dùng rời ví, Android chỉ ghi nhận vòng đời của màn hình ví.

## Kiểm thử và giới hạn bằng chứng

| Ca | Cách đã kiểm | Kết quả |
|---|---|---|
| Cùng bốn số đo, người nhận mới, số tiền trung bình | 135 tổ hợp so sánh Java với bộ chấm trên web | Quyết định khớp 135/135 |
| Học phí 2 triệu, xem hóa đơn trong ví 4 phút | Đồng hồ kiểm thử, 17 giây xem lại ngoài hóa đơn | Hoàn tất, trừ đúng một lần |
| Cùng số tiền và thời gian, người dùng ra ngoài tra hóa đơn | Đồng hồ kiểm thử | 0.1 hỏi thêm; 0.2.0 hoàn tất và còn 18 triệu |
| Học phí 2 triệu, nhấn Home, chờ 240,003 giây thực rồi mở lại đúng giao dịch | Android Emulator API 30, APK 0.2.0 | Ví đo được 1 lần ẩn trong 239.755 ms; xác nhận lần đầu đi thẳng đến “Đã chuyển tiền thử” |
| Cùng lượt rời ví 4 phút, thêm 10 lần quay lại sửa | Đồng hồ kiểm thử | Vẫn yêu cầu xác minh; chọn giữ thì số dư giữ nguyên |
| Nhiều bước liên tiếp rất nhanh, số tiền 100 nghìn | Đồng hồ kiểm thử | Có cờ quan sát, vẫn hoàn tất |
| Lượt mới, tắt đo, chuyển 6 triệu rồi giữ | Android Emulator API 30 | Hiện cảnh báo theo số tiền. Giữ lệnh thành công |
| Lượt 2 triệu có đồng ý đo, mở và đóng hóa đơn | Android Emulator API 30, thao tác qua ID | Đi đủ sáu màn, hoàn tất và hiện số liệu |

Trong ca có 17 giây xem lại, 0 lần sửa và 1 lần rời ví 240 giây, khoảng cách k-NN gốc bằng 10,002. Khi bỏ hai số đo rời ví, khoảng cách còn 0,348, dưới ngưỡng minh họa 3,736. Cùng ca đó với 10 lần sửa có khoảng cách sau khi bỏ số đo rời ví bằng 6,591, nên ví vẫn hỏi thêm. Đây là khoảng cách trong không gian đặc trưng.

Tệp phát hành mới nhất là `TechIn-Bank-0.2.1.apk` (24.583 byte, SHA-256 `21bc67c33d0ba5c2f583551fffe6e0f8bb3c5912616b095b35ce65770d623f5c`, [trang phát hành](https://github.com/giaminhh041223/nhip-an-android-downloads/releases/tag/v0.2.1)). So với 0.2.0, bản này chỉ đổi tên ứng dụng và tiêu đề ví sang TechIn Bank, ký cùng khóa debug nên cài đè được; các kết quả thử trên emulator trong bảng trên được ghi với 0.2.0. Tệp phát hành cũ `Nhip-An-0.2.0.apk` có kích thước 24.565 byte và SHA-256 `d959c0fec7d45d6d599e8baf36b81a2f38e891ed8daed0ebdf56b98b631cee7c`. Tệp tải lại công khai khớp với bản đã cài trên emulator. [Trang phát hành](https://github.com/giaminhh041223/nhip-an-android-downloads/releases/tag/v0.2.0)

135 tổ hợp trên kiểm tra hai bản triển khai của cùng một mô hình. Chúng không phải 135 người dùng hay 135 ca lừa đảo. Chưa có số liệu độ nhạy hoặc tỷ lệ báo nhầm trên giao dịch của người thật. Người bị hướng dẫn mà vẫn thao tác như thường có thể lọt. [Khảo sát dữ liệu công khai](../evaluation/public-data-survey.md)

**Tái chạy.** Từ gốc repo dùng Node.js và JDK 17 trở lên để chạy `node android/qa/check.mjs`. Với Android SDK Platform 35, Build Tools 34 và JDK 17, vào thư mục `android/` chạy `.\gradlew.bat :app:assembleDebug`. APK nằm ở `app/build/outputs/apk/debug/app-debug.apk`. Cài bản vừa build trên một emulator thử riêng. Từ gốc repo, với Python 3 và adb trong PATH, chạy `python android/qa/phone_smoke.py --serial emulator-5554` (thay serial bằng kết quả `adb devices`).

## Kế hoạch tới hạn nộp

Trong transcript, team mô tả luồng chuyển tiền ở 04:24–05:13, đề nghị thống nhất schema ở 08:10–08:19 và ID của element ở 10:40–11:06. Đoạn 09:31–10:25 thống nhất thu gọn phần hỏi đáp và giữ cảnh báo cho video. Đoạn 11:25–12:56 ưu tiên app Android, dự kiến ghép hai phần lúc 21h hôm sau và giao phần trình bày cho Quang Minh. Các mốc dưới đây là lịch làm việc đề xuất theo giờ Việt Nam.

| Mốc | Phụ trách | Đầu ra và tiêu chí hoàn tất |
|---|---|---|
| Tối 30/11 | A · Business 01 | Bàn giao bản APK, schema v1, cách cài và hai ca kiểm thử trên. Khi cần đổi ID, cập nhật schema và test cùng lần sửa. |
| Sáng 01/12 | C · Business 03 và thành viên làm bộ mô phỏng | Tích hợp trên package thử theo ID. Chạy trên ít nhất một điện thoại Android thật, ghi phiên bản Android, kết quả từng bước, số dư sau khi giữ và lỗi có thể tái hiện. |
| Sáng–chiều 01/12 | B · Business 02 | Giữ cố định số tiền và người nhận, thử cặp tra hóa đơn trong/ngoài ví. Tách riêng người chuyển nhanh hợp lệ và người được hướng dẫn nhưng thao tác bình thường. Nếu có người thử đồng ý, ghi kết quả theo người và kịch bản, giữ một nhóm riêng để đánh giá; nếu mẫu ít, báo số đếm cùng mẫu số. |
| Chiều 01/12 | A và trưởng nhóm | Xác nhận giờ hẹn và giờ đóng cổng của BTC. Thử link web trên mạng di động, từ ví tới bàn chuyên viên. Đối chiếu vai trò hai bản trong slide và hướng dẫn. |
| 21h 01/12, chờ team xác nhận | A + B + C + thành viên tích hợp | Dùng cùng APK chạy hai lượt chuẩn và ca rời ví. Đối chiếu ID, lý do cảnh báo và số dư. Khóa phiên bản sau khi tái chạy test. Nếu tích hợp ngoài chậm, giữ bản đã kiểm thử để quay phim. |
| Sau buổi ghép | Quang Minh, C hỗ trợ | Quay thao tác thật trong tối đa 3 phút. Gợi ý 0:00–0:25 vấn đề, 0:25–1:20 ca hóa đơn, 1:20–2:10 giữ lệnh, 2:10–2:50 bàn chuyên viên và giới hạn bằng chứng. Dùng giao dịch được tạo trên web khi quay bàn chuyên viên. |
| Sáng 02/12, ưu tiên trước giờ BTC đóng cổng | Trưởng nhóm + A | Dùng điện thoại sạch mở link trong hướng dẫn PDF ≤1 trang A4, kiểm tra deck PDF ≤10 slide, MP4 ≤3 phút và ZIP mã nguồn có README, tài sản, thư viện và công cụ AI. Khóa slide trước khi nộp. Giữ ít nhất hai giờ dự phòng nếu giờ đóng cổng cho phép. |

Phần Android dùng Android SDK/Gradle, Gradle Wrapper và mã giao diện Java. Ảnh QR được tạo từ chuỗi thử công khai trong schema. Tài sản mô hình sao từ `risk/model.js`. Codex hỗ trợ triển khai và viết kiểm thử. Khi đóng gói mã nguồn, mang theo thư mục `android/`, `contracts/` và mã rủi ro tại gốc repo, bỏ cache Gradle và thư mục build.
