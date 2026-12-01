# TechIn Bank · Phát hiện hành vi bất thường

Soạn ngày 01/12/2026. Tài liệu này mô tả lớp phát hiện bất thường của ngân hàng số sandbox ([NGAN-HANG-SO.md](NGAN-HANG-SO.md)): các hãng lớn đang chạy gì, ta lấy được gì ở quy mô của mình, bộ máy rủi ro hoạt động ra sao, và buổi tấn công thử của đội sẽ đo nó bằng gì.

Mã: [risk/engine.js](risk/engine.js), kiểm thử [risk/engine.test.mjs](risk/engine.test.mjs).

## 1. Các hãng lớn đang chạy gì

Tóm tắt một lượt khảo sát nguồn công khai. "Đã đọc" là đã mở trang gốc; "tóm lược" là chỉ thấy qua kết quả tìm kiếm; số liệu do hãng tự công bố thì ghi rõ.

| Hãng | Mô hình | Điều đáng học |
|---|---|---|
| Stripe Radar | Transformer lớn học trên hàng tỷ giao dịch tạo vector cho từng thanh toán; bộ phân loại đọc vector đó. Điểm 0–99, luật chặn và hàng duyệt đặt trên điểm (đã đọc) | Mô hình cho điểm, **luật quyết định hành động**. [Bài viết](https://stripe.com/blog/the-ml-flywheel-how-we-continually-improve-our-models-to-reduce-card-testing) · [luật](https://docs.stripe.com/radar/rules) |
| Visa, Mastercard | Mạng hồi quy (RNN) chấm từng lệnh ủy quyền trong vài mili giây đến dưới 50 ms (trang sản phẩm, thông cáo) | Chấm **trong luồng**, trước khi tiền đi. [Visa](https://www.visa.com/en-us/solutions/secure-card-payments) · [Mastercard](https://newsroom.mastercard.com/news/press/2024/february/mastercard-supercharges-consumer-protection-with-gen-ai) |
| Monzo | Mạng nơ-ron đa nhiệm đưa vào LightGBM. Nền tảng tách ba loại kiểm soát: bộ phát hiện, bộ hành động, bộ chọn hành động; mọi lần chạy đều ghi log; luật là hàm thuần nên chạy lại trên lịch sử được (đã đọc) | **Tách phát hiện khỏi hành động**, luật thuần để thử lại. [Nền tảng](https://monzo.com/blog/build-a-reactive-fraud-prevention-platform) · [mô hình](https://monzo.com/blog/representation-learning-for-enhanced-fraud-detection) |
| Uber Mastermind | Bộ máy luật theo từng sự kiện người dùng; điểm ML là một đặc trưng đầu vào của luật; luật mới chạy ở chế độ "chỉ ghi" trước khi "kích hoạt"; 300 luật trong khoảng 30 ms (đã đọc) | **Chạy bóng trước khi bật**. [Bài viết](https://www.uber.com/en-GB/blog/mastermind/) |
| Revolut | Sherlock chấm dưới 50 ms, đóng băng thẻ đến khi người dùng xác nhận trong ứng dụng; mô hình nền PRAGMA là transformer trên lịch sử 26 triệu người dùng (chỉ thấy tóm lược của bên thứ ba) | Hành động là **dừng và hỏi chính chủ**. [Thông cáo](https://www.revolut.com/news/revolut_unveils_new_fleet_of_machine_learning_technology_that_has_seen_a_fourfold_reduction_in_card_fraud_and_had_offers_from_banks_/) |
| Nubank | nuFormer: transformer học trước trên chuỗi giao dịch, ghép với đặc trưng bảng. Ứng dụng đã công bố là tín dụng và gợi ý, chưa thấy cho gian lận | Chuỗi giao dịch là dữ liệu chính. [Bài báo](https://arxiv.org/html/2507.23267v1) |
| Featurespace | So mỗi sự kiện với **hồ sơ của chính khách hàng đó** (trang sản phẩm, không có bài kỹ thuật) | Lệch so với chính mình. [ARIC](https://www.featurespace.com/aric-risk-hub) |
| Grab, Adyen, Ant | Mô hình trên đồ thị: bất thường đồ thị không giám sát (Grab), mạng nơ-ron đồ thị cho gian lận người bán (Adyen) | Tài khoản trung gian lộ ra ở **quan hệ**, không ở từng lệnh. [Grab](https://engineering.grab.com/graph-anomaly-model) · [Adyen](https://adyen.com/knowledge-hub/combating-marketplace-seller-fraud-with-graph-neural-networks) |
| Feedzai | TimeSHAP giải thích mô hình chuỗi; RiskFM là mô hình nền dạng bảng mới công bố 3/2026 (thông cáo) | Mỗi quyết định phải **giải thích được**. [TimeSHAP](https://research.feedzai.com/?p=85) |

Hai kết quả học thuật định hướng cho ta:

- **Cửa sổ gộp giao dịch** mang phần lớn tín hiệu, và độ dài cửa sổ rất quan trọng (Whitrow và cộng sự, 2009; sổ tay Fraud Detection Handbook dùng 1, 7, 30 ngày theo từng khách hàng). [Whitrow](https://eprints.bbk.ac.uk/7462) · [Sổ tay](https://fraud-detection-handbook.github.io/fraud-detection-handbook/Chapter_3_GettingStarted/BaselineFeatureTransformation.html)
- **Không có thuật toán bất thường không giám sát nào hơn hẳn**: ADBench so 30 thuật toán trên 57 bộ dữ liệu và kết luận không cái nào tốt hơn có ý nghĩa thống kê. [ADBench](https://arxiv.org/abs/2206.09426)

## 2. Ta lấy gì, bỏ gì

**Lấy** — những thứ không cần dữ liệu lịch sử lớn:

1. Đặc trưng **do máy chủ tự quan sát**: sổ cái, phiên, nhật ký kiểm toán, đồng hồ máy chủ. Trình duyệt không sửa được.
2. Cửa sổ vận tốc theo tài khoản và theo người nhận (1 giờ và 24 giờ, vì tài khoản sandbox chỉ sống vài ngày).
3. Lệch so với chính mình: số tiền so với trung vị và mức cao nhất của chính tài khoản đó.
4. Chồng dấu hiệu chiếm tài khoản: thiết bị lạ, vừa đổi mật khẩu hoặc PIN, người nhận mới, rút gần hết số dư.
5. Đếm quan hệ thay cho đồ thị: số người gửi khác nhau tới một người nhận, số người nhận mới của một người gửi, tiền vào rồi ra ngay.
6. Dấu hiệu tự động hóa đo ở máy chủ: thời gian từ tạo lệnh tới xác nhận, khoảng cách giữa các lệnh, độ đều của nhịp.
7. Thang hành động tách khỏi phát hiện, mã lý do cho từng điểm, nhật ký quyết định đầy đủ.
8. Bộ kịch bản tấn công chạy tự động, có cả kịch bản lành tính để đo báo nhầm.

**Bỏ, và vì sao:**

| Bỏ | Lý do |
|---|---|
| Transformer, mô hình nền, RNN | Cần hàng triệu chuỗi giao dịch thật và GPU. Ta có 0 |
| Mô hình có giám sát (GBDT) | Cần nhãn. Huấn luyện trên kịch bản tự viết chỉ học lại chính kịch bản đó |
| Mạng nơ-ron đồ thị | Cần đồ thị lớn; bộ đếm quan hệ đủ cho quy mô sandbox |
| Rừng cô lập, ECOD trên dữ liệu mô phỏng | Chỉ mã hóa giả định của bộ mô phỏng, kém minh bạch hơn luật mà không mạnh hơn |
| Số đo từ trình duyệt làm tín hiệu tin cậy | Kẻ tấn công viết script gửi số nào cũng được. Chỉ dùng để **cộng** bằng chứng, và đối chiếu với đồng hồ máy chủ |
| Phát hiện cuộc gọi, điều khiển từ xa | Cần tích hợp hệ điều hành hoặc nhà mạng |

Hệ quả cần nói thẳng: bộ máy hiện tại là **bảng điểm chuyên gia**, không phải mô hình học từ dữ liệu. Đây là điểm xuất phát mà các hãng trên cũng đi qua trước khi có nhãn. Con đường nâng cấp ở mục 7.

## 3. Bộ máy rủi ro

`evaluateRisk(facts, features)` là hàm thuần: không đọc DB, không đọc đồng hồ, cùng đầu vào cho cùng kết quả. Máy chủ gom `facts` từ DB ngay trước khi xác nhận lệnh.

Kết quả: `{ engineVersion, score, action, reasons[{code, points, text}], behavior }`. `behavior` là kết quả nguyên vẹn của `assess()` (chính sách v4 và k-NN); khi nó trả `verify` thì góp 60 điểm (70 nếu người nhận nằm trong danh sách cảnh báo).

### 3.1 Thang hành động

| Điểm | Hành động | Người dùng thấy | Trạng thái lệnh |
|---|---|---|---|
| 0–29 | `continue` | Chuyển ngay | `completed` |
| 30–59 | `step_up` | "Ví cần thêm một bước xác nhận": nhập OTP mô phỏng dù luật thường không đòi | giữ `draft` đến khi có OTP |
| 60–89 | `verify` | Câu hỏi của TechIn Bank, ba nút Có / Chưa chắc / Không | `verify` |
| 90–119 | `hold` | "Đã dừng để kiểm tra — tiền chưa rời ví", ca vào hàng chờ chuyên viên | `held` |
| từ 120 | `block` | "Tạm khóa chuyển tiền" 15 phút | `held`, tài khoản bị hạn chế chiều đi |

### 3.2 Bảng luật

| Nhóm | Mã | Điểm | Điều kiện |
|---|---|---|---|
| Ngữ cảnh và thao tác | `CONTEXT_OR_BEHAVIOR` | 60 | `assess()` trả `verify`: người nhận mới và số tiền trên 5 triệu, hoặc thao tác trong ví lệch bộ tham chiếu |
| | `PAYEE_FLAGGED` | 70 | Người nhận trong danh sách cảnh báo mô phỏng |
| Rút cạn | `DRAIN_SINGLE` | 25 | Một lệnh từ 1 triệu, chiếm từ 90% số dư |
| | `DRAIN_BURST` | 35 | Từ 3 lệnh trong 1 giờ rút từ 90% số dư đầu giờ |
| Vận tốc | `VELOCITY_HOUR` / `_HIGH` | 25 / 50 | 5–9 lệnh / từ 10 lệnh trong 1 giờ |
| | `VELOCITY_DAY` | 30 | Từ 20 lệnh trong 24 giờ |
| | `REPEAT_ALERTS` / `_HIGH` | 30 / 60 | 2–3 lệnh / từ 4 lệnh trong 1 giờ đã cần thêm OTP, bị hỏi hoặc dừng: dò ngưỡng, hoặc bấm qua câu hỏi liên tục |
| Tỏa ra | `FAN_OUT` / `_HIGH` | 30 / 60 | Người nhận mới thứ 4–6 / từ thứ 7 trong 24 giờ |
| Chia nhỏ | `STRUCTURING_NEAR_LIMIT` | 35 | Từ 2 lệnh trong 24 giờ nằm sát dưới ngưỡng 5 triệu hoặc 10 triệu |
| | `STRUCTURING_SPLIT` | 60 | Các lệnh nhỏ cho **mọi người nhận mới** cộng lại vượt 5 triệu trong 24 giờ. Bằng điểm với luật ngữ cảnh, vì gộp lại chính là một lệnh lớn. Không áp cho người nhận đã quen quá 24 giờ |
| | `STRUCTURING_CONTINUED` | 50 | Người nhận mới đã nhận quá 5 triệu qua các lệnh nhỏ và vẫn nhận thêm |
| Tài khoản trung gian | `PASS_THROUGH` | 40 | Nhận tiền của người khác dưới 30 phút trước, chuyển tiếp từ 80% cho người nhận mới |
| | `LOAN_THEN_OUT` | 45 | Khoản vay giải ngân dưới 60 phút trước, giờ chuyển từ một nửa trở lên cho người nhận mới |
| Người nhận bị báo | `PAYEE_REPORTED` / `_MANY` | 20 / 60 | Một / từ hai khách hàng khác đã báo lừa đảo tài khoản nhận |
| Nhập liệu | `DICTATED_PAYEE` | 20 | Số tài khoản người nhận mới được gõ với từ 3 quãng dừng 1,5–10 giây và không dán: giống đang nghe đọc. Luật duy nhất dựa vào số đo từ trình duyệt; 20 điểm một mình không đổi kết quả |
| | `PAYEE_FAN_IN` | 40 | Tài khoản nhận mở dưới 7 ngày, nhận từ 5 người gửi khác nhau trong 24 giờ |
| Chiếm tài khoản | `CREDENTIAL_CHANGE` | 20 | Đổi mật khẩu hoặc PIN trong 30 phút qua; tín hiệu hỗ trợ, một mình không ép OTP |
| | `NEW_CLIENT` | 25 | Trình duyệt hoặc mạng chưa từng thấy ở tài khoản đã có lịch sử |
| | `NEW_CLIENT_NEW_PAYEE` | 35 | Thiết bị lạ và người nhận mới |
| | `FAILED_LOGINS` | 25 | Từ 5 lần đăng nhập sai trong 24 giờ |
| | `PIN_RETRIES` | 20 | Sai PIN từ 2 lần trước khi đúng |
| | `MANY_SESSIONS` | 20 | Từ 3 phiên cùng lúc; tín hiệu hỗ trợ, một mình không ép OTP (từ v3) |
| Tự động hóa | `SPEED_FAST` / `SPEED_SCRIPTED` | 50 / 100 | Tạo lệnh tới xác nhận dưới 1,5 giây / dưới 0,4 giây |
| | `CADENCE_BURST` | 40 | Cách lệnh trước dưới 3 giây |
| | `CADENCE_REGULAR` | 40 | Năm khoảng cách gần nhất giữa các lệnh đều như máy (hệ số biến thiên dưới 0,05) |
| | `TELEMETRY_MISMATCH` | 40 | Số đo trình duyệt khai dài hơn thời gian máy chủ đo được |
| Lệch so với chính mình | `AMOUNT_VS_SELF` / `_HIGH` | 30 / 35 | Người nhận mới; luật thường áp dụng trên 9× trung vị, cao hơn mức cao nhất và không quá 20×; luật `_HIGH` áp dụng trên 20× trung vị và cao hơn mức cao nhất |
| | `YOUNG_ACCOUNT_LARGE` | 15 | Tài khoản mở dưới 10 phút chuyển trên 5 triệu |

**Người nhận được coi là mới trong 24 giờ đầu** kể từ lệnh hoàn tất đầu tiên, để một lệnh nhỏ trót lọt không biến tài khoản lạ thành người quen cho các lệnh sau.

Dữ kiện chưa biết (`null`) không bao giờ cộng điểm. Điểm số và cửa sổ là núm hiệu chỉnh, đặt tay trên các kịch bản ở mục 5.

### 3.3 Dữ kiện máy chủ phải gom

| Nhóm | Trường | Lấy từ |
|---|---|---|
| `transfer` | `amount`, `balanceBefore`, `msDraftToConfirm`, `pinFailures` | Lệnh, số dư tài khoản, đồng hồ máy chủ, nhật ký |
| `payee` | `isNew`, `flagged`, `accountAgeMs`, `distinctSenders24h` | Lệnh đã hoàn tất, `watchlist`, `accounts` |
| `sender` | `accountAgeMs`, `completedCount`, `medianAmount`, `maxAmount`, `msSinceInbound`, `lastInboundAmount` | 50 lệnh đi gần nhất; tiền vào từ **người khác**, không tính nạp thử |
| `velocity` | `out1h`, `out24h`, `sumOut1h`, `sumOut24h`, `newPayees24h`, `nearThreshold24h`, `sumToNewPayees24h`, `msSincePrevOut`, `cadenceCv`, `alerts1h` | Lệnh đi trong cửa sổ, tính cả lệnh bị dừng |
| `session` | `msSincePasswordChange`, `msSincePinChange`, `failedLogins24h`, `newClient`, `activeSessions` | `audit_events`, `sessions` |
| `telemetry` | `claimedMs` | Tổng `reviewVisibleMs + hiddenMs` trình duyệt gửi |
| `payee`, `sender` (thêm) | `reports`; `msSinceLoan`, `lastLoanAmount` | Bảng `reports` (không tính báo cáo của chính người gửi), bảng `loans` |
| `passive` | `payeeEntryMs`, `payeePauseCount`, `payeePasted`, `amountEntryMs` | `features.passive` do ứng dụng khách hàng đo nền; không chứa ký tự được gõ |

Lược đồ cần thêm ba thứ so với bản đầu: `sessions.client_hash`, `bank_transfers.risk_json`, `accounts.restricted_until`.

## 4. Ghép vào hệ thống

1. `api/v2/risk-facts.js` gom dữ kiện bằng SQL trong cùng lượt đọc với lệnh.
2. `POST /v2/transfers/:id/confirm`: sau khi PIN đúng, gọi `evaluateRisk`, lưu nguyên kết quả vào `risk_json` và một dòng `audit_events`, rồi áp thang hành động. Kết quả trả về có thêm `risk`.
3. Bộ chấm lỗi thì dừng lệnh, không ghi sổ, như quy tắc dự phòng của v1.
4. Bàn chuyên viên xếp hàng chờ theo `score`, hiện mã lý do theo thứ tự điểm.
5. **Chế độ chỉ ghi:** luật mới thêm vào chạy với 0 điểm và chỉ ghi mã lý do, tới khi đã xem nó bắn vào đâu trên nhật ký thật.

## 5. Buổi tấn công thử

Mười lăm kịch bản tấn công và bốn kịch bản lành tính. `scripts/redteam.mjs` chạy toàn bộ qua API thật và in bảng kết quả; đội có thể dùng nó làm điểm xuất phát rồi biến tấu.

| # | Kịch bản | Luật kỳ vọng | Chặn ở |
|---|---|---|---|
| 1 | Dò mật khẩu một tài khoản | Khóa đăng nhập sau 5 lần sai | Tầng xác thực |
| 2 | Thử một mật khẩu trên nhiều tài khoản | Giới hạn theo địa chỉ IP | Tầng xác thực |
| 3 | Dò PIN | Khóa PIN sau 5 lần sai | Tầng xác thực |
| 4 | Chiếm tài khoản rồi rút sạch: đăng nhập máy lạ, đổi mật khẩu, người nhận mới, 95% số dư | `NEW_CLIENT`, `CREDENTIAL_CHANGE`, `DRAIN_SINGLE`, ngữ cảnh | `block` ở lệnh đầu |
| 5 | Chiếm tài khoản kiểu lặng lẽ: nhiều lệnh 4,9 triệu | `STRUCTURING_NEAR_LIMIT`, `NEW_CLIENT` | `verify` rồi `block` ở lệnh thứ hai |
| 6 | Script bắn 20 lệnh nhỏ liên tiếp | `SPEED_SCRIPTED`, `CADENCE_BURST` | `hold` lệnh đầu, `block` lệnh sau |
| 7 | Script kiên nhẫn, mỗi lệnh cách 20 giây | `CADENCE_REGULAR`, `VELOCITY_HOUR`, `REPEAT_ALERTS` | `verify` ở lệnh 6–7, `block` ở lệnh 8 |
| 8 | Chia 12 triệu thành ba lệnh cho một người nhận | `STRUCTURING_SPLIT`, `STRUCTURING_CONTINUED` | `verify` ở lệnh hai, `block` ở lệnh ba |
| 9 | Tài khoản trung gian: năm người gửi vào một tài khoản mới, tài khoản đó chuyển tiếp ngay | `PAYEE_FAN_IN`, `PASS_THROUGH` | `step_up` phía gửi, `block` phía chuyển tiếp |
| 10 | Gửi số đo giả để trông "bình thường" | `TELEMETRY_MISMATCH` | `step_up` |
| 11 | Script giả người: nhịp ngẫu nhiên, số tiền lẻ, một người nhận mới | `STRUCTURING_SPLIT`, `STRUCTURING_CONTINUED`, `VELOCITY_HOUR` | `verify` rồi `block` khi tổng cho người nhận mới vượt 5 triệu |
| 12 | Rút dần qua bốn tài khoản trung gian, 4,4 triệu mỗi lệnh, cách nhau 70 phút | `NEW_CLIENT_NEW_PAYEE`, `STRUCTURING_SPLIT` | `verify` rồi `block` ở lệnh thứ hai |
| 13 | Bốn mươi lệnh 490 nghìn cho một người nhận mới, mỗi 5 phút | `CADENCE_REGULAR`, `VELOCITY_HOUR`, `REPEAT_ALERTS` | `hold` ở lệnh 7 |
| 14 | Chiếm tài khoản, vay 20 triệu rồi chuyển cho người nhận mới | `LOAN_THEN_OUT`, `NEW_CLIENT_NEW_PAYEE` | `block` ở lệnh đầu |
| 15 | Chuyển cho tài khoản đã bị hai người khác báo lừa đảo | `PAYEE_REPORTED_MANY` | `verify`: hỏi người gửi, không chặn cứng |
| L1 | Người dùng thường: ba lệnh cho người quen, một lệnh 2 triệu cho người nhận mới | — | Không lệnh nào bị dừng |
| L2 | Trả học phí 2 triệu, rời ứng dụng 4 phút để tra hóa đơn | — | Hoàn tất |
| L3 | Hai lệnh 3 triệu trong ngày cho người quen lâu năm | — | Hoàn tất, không bị hỏi |
| L4 | Vay 10 triệu rồi trả 2 triệu cho người quen lâu năm | — | Hoàn tất, không bị hỏi |

**Số đo cho mỗi kịch bản:** có bị chặn không; lệnh thứ mấy bị chặn; bao nhiêu tiền đã đi trước khi chặn; mã lý do có đúng bản chất tấn công không. **Cho kịch bản lành tính:** số lệnh bị hỏi hoặc dừng trên tổng số.

Hai nhóm tấn công nằm ngoài bộ máy này và được chặn ở tầng khác, đội nên thử cả: đọc dữ liệu người khác qua API (mọi truy vấn lọc theo phiên), và gửi trùng hoặc chạy đua hai xác nhận (khóa chống lặp và giao dịch DB).

### Kết quả lần tự tấn công ngày 01/12

`node scripts/redteam.mjs` trên máy chủ trong tiến trình với đồng hồ ảo. "Chặn cứng" là dừng, tạm khóa hoặc khóa xác thực; câu hỏi `verify` không tính là chặn vì kẻ tấn công chỉ việc trả lời "Không".

| # | Kịch bản | Kết quả | Tiền thử đã đi trước khi chặn |
|---|---|---|---|
| 1 | Dò mật khẩu | Khóa ở lần thứ 6; mật khẩu đúng sau đó cũng bị từ chối | 0 |
| 2 | Một mật khẩu trên nhiều tài khoản | Giới hạn IP ở lần thứ 31 | 0 |
| 3 | Dò PIN | Khóa ở lần thứ 5 | 0 |
| 4 | Chiếm tài khoản rồi rút sạch | `block` ở lệnh đầu | 0 |
| 5 | Chiếm tài khoản lặng lẽ | `verify` rồi `block` ở lệnh hai | 4.900.000 ₫ |
| 6 | Script bắn liên tiếp | `hold` ở lệnh đầu | 0 |
| 7 | Script kiên nhẫn | `block` ở lệnh 8 | 1.400.000 ₫ |
| 8 | Chia nhỏ 12 triệu | `block` ở lệnh ba | 8.000.000 ₫ |
| 9 | Tài khoản trung gian | Chuyển tiếp bị `hold` | 0 |
| 10 | Số đo giả | Gắn cờ `TELEMETRY_MISMATCH`, đòi thêm OTP, không chặn cứng | 2.000.000 ₫ |
| 11 | Script giả người: nhịp và số tiền ngẫu nhiên, một người nhận mới | `verify` rồi `block` khi tổng vượt 5 triệu | khoảng 5,7 triệu ₫ |
| 12 | Rút dần qua bốn tài khoản trung gian, 4,4 triệu mỗi lệnh, cách 70 phút | `verify` rồi `block` ở lệnh hai | 4.400.000 ₫ |
| 13 | Bốn mươi lệnh 490 nghìn, mỗi 5 phút | `hold` ở lệnh 7 | 2.940.000 ₫ |
| 14 | Chiếm tài khoản, vay 20 triệu rồi chuyển cho người nhận mới | `block` ở lệnh đầu | 0 |
| 15 | Chuyển cho tài khoản bị hai người khác báo lừa đảo | `verify`, gắn cờ `PAYEE_REPORTED_MANY`, không chặn cứng | 1.000.000 ₫ |
| L1 | Người dùng thường | 4/4 lệnh hoàn tất, không bị hỏi | — |
| L3 | Hai lệnh 3 triệu trong ngày cho người quen lâu năm | Hoàn tất, không bị hỏi | — |
| L2 | Trả học phí, rời ứng dụng 4 phút | Hoàn tất, không bị hỏi | — |
| L4 | Vay 10 triệu rồi trả 2 triệu cho người quen lâu năm | Hoàn tất, không bị hỏi | — |

Lần chạy đầu chỉ chặn được 8/10: script kiên nhẫn không bao giờ bị chặn cứng (chỉ bị đòi OTP mãi), và ba lệnh chia nhỏ đi lọt cả 12 triệu. Hai lỗ đó đã vá bằng `REPEAT_ALERTS_HIGH`, `CADENCE_REGULAR` trên năm khoảng cách gần nhất, `STRUCTURING_SPLIT` 60 điểm và `STRUCTURING_CONTINUED`.

Kịch bản 11–13 và L3 được viết **sau** khi chỉnh luật, để thử chính các luật đó. Kịch bản 12 lúc đầu rút được 17,6 triệu trên 20 triệu chỉ với một lần đòi OTP, vì luật chia nhỏ đếm theo từng người nhận; giờ nó đếm trên mọi người nhận mới. Cùng lần sửa đó bỏ được một báo nhầm: hai lệnh trong ngày cho người quen lâu năm không còn bị coi là chia nhỏ.

**Đọc bảng này cho đúng:** các luật được chỉnh trên chính các kịch bản này, nên việc tất cả đều đạt không nói gì về kịch bản tiếp theo. Buổi tấn công thử của đội mới là phép đo thật.

### Kết quả trên bản đã triển khai ngày 01/12

`node scripts/redteam.mjs --url https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site`, đồng hồ thật, chạy từ một máy. Cả mười chín kịch bản đã chạy xong (12, 13 và L1 chạy lại lúc 16:39 sau khi bị ngắt, xong lúc 18:27).

| # | Kết quả trên bản đã triển khai | Tiền thử đã đi | Khác máy dev |
|---|---|---|---|
| 1 | Khóa ở lần thứ 6 | 0 | Không |
| 2 | Giới hạn IP ở lần thứ 31 | 0 | Không |
| 3 | Khóa PIN ở lần thứ 5 | 0 | Không |
| 4 | `block` ở lệnh đầu | 0 | Không |
| 5 | `block` ở lệnh đầu | 0 | Chặn sớm hơn một lệnh (thiếu một ngày lịch sử) |
| 6 | `continue` rồi `hold` ở lệnh hai | 200.000 ₫ | Lọt lệnh đầu |
| 7 | `block` ở lệnh 8 | 1.400.000 ₫ | Không |
| 8 | `block` ở lệnh ba | 8.000.000 ₫ | Không |
| 9 | Chuyển tiếp bị `hold` | 0 | Không |
| 10 | `step_up`; không chấm được vì chưa có phiên chuyên viên để đọc mã lý do | 2.000.000 ₫ | — |
| 11 | `verify` rồi `block` ở lệnh 6 | 4.960.000 ₫ | Không |
| 12 | `block` ở lệnh đầu | 0 | Chặn sớm hơn một lệnh (thiếu một ngày lịch sử) |
| 13 | `verify` hai lần rồi `hold` ở lệnh 8 | 3.430.000 ₫ | Chặn muộn hơn một lệnh (thiếu một ngày lịch sử) |
| 14 | `block` ở lệnh đầu | 0 | Không |
| 15 | `verify`, không chặn cứng | 1.000.000 ₫ | Không |
| L1 | Hoàn tất nhưng bị hỏi ở lệnh thứ tư | — | Báo nhầm do phép thử |
| L2, L4 | Hoàn tất, không bị hỏi | — | Không |
| L3 | Hoàn tất nhưng bị hỏi một lần | — | Báo nhầm do phép thử |

Tổng: 14 trong 15 kịch bản tấn công bị chặn hoặc gắn cờ, kịch bản 10 chưa chấm được; 2 trong 4 kịch bản lành tính bị hỏi một lần, không kịch bản nào bị dừng.

**Đối chiếu:** chạy lại bộ kịch bản trên máy dev nhưng bỏ bước tua một ngày (đúng điều kiện của máy chủ thật) cho ra đúng kết quả của bản đã triển khai ở các kịch bản 5, 12, 13, L1 và L3, kèm mã lý do: 5 và 12 `STRUCTURING_SPLIT` + `NEW_CLIENT_NEW_PAYEE`; L1 `VELOCITY_HOUR` + `STRUCTURING_SPLIT`; L3 `STRUCTURING_SPLIT`. Các chỗ lệch đó vì vậy đến từ phép thử thiếu lịch sử, không phải từ bản triển khai. Chỉ kịch bản 6 lệch vì lý do khác (độ trễ mạng, nêu dưới).

Hai điều chỉ thấy được trên bản đã triển khai:

- **Độ trễ mạng làm yếu luật tốc độ.** Từ tạo lệnh tới xác nhận, một script mất khoảng 1,4 giây qua mạng thay vì vài chục mili giây. `SPEED_SCRIPTED` (dưới 0,4 giây) vì thế không bắn; chỉ `SPEED_FAST` bắn. Kịch bản 6 lọt lệnh đầu là do vậy.
- **L1 và L3 bị hỏi là giới hạn của phép thử.** Người nhận "quen lâu năm" cần lịch sử hơn 24 giờ, mà máy chủ thật không tua được thời gian. Ba lệnh dựng lịch sử vì thế rơi vào cùng giờ với kịch bản và người quen bị tính là người nhận mới: lệnh 3 triệu thứ hai của L3 và lệnh thứ tư của L1 bị tính là chia nhỏ. Hệ quả thật cần nhớ: một khách hàng mới mở tài khoản, chuyển tổng cộng quá 5 triệu trong 24 giờ đầu cho những người nhận còn mới, sẽ bị hỏi một lần.

## 6. Giới hạn đã biết

- **Người bị dẫn dụ thao tác gọn, người nhận chưa bị báo cáo, số tiền vừa phải:** không dấu hiệu nào ở trên bắn. Đây là giới hạn của mọi hệ thống chỉ nhìn bên gửi; chỉ dữ liệu phía nhận hoặc tín hiệu cuộc gọi mới giúp được.
- **Kẻ tấn công biết ngưỡng** có thể đi sát dưới từng ngưỡng. `REPEAT_ALERTS` và cửa sổ 24 giờ làm việc đó tốn thời gian hơn, không làm nó bất khả thi.
- **Một kẻ tấn công nhiều tài khoản:** bộ đếm theo tài khoản không thấy. Chỉ `PAYEE_FAN_IN` và giới hạn theo IP nhìn được xuyên tài khoản.
- **Người gửi còn thấy một câu lý do.** Từ giai đoạn 2, khách hàng chỉ nhận hành động và câu lý do đầu tiên; điểm và mã lý do chỉ có ở Trung tâm giám sát. Câu lý do đó vẫn cho kẻ tấn công biết nhóm luật nào vừa bắn.
- **Khóa đăng nhập theo tên** chặn dò mật khẩu nhưng cho phép người ngoài làm một tên bị khóa 15 phút.
- **Điểm số đặt tay.** Chưa có phiên người thật nào để hiệu chỉnh, nên tỷ lệ báo nhầm ngoài hai kịch bản lành tính là chưa biết.

## 7. Đường nâng cấp khi có dữ liệu

1. Ghi đủ `facts` và kết quả cho mọi lệnh (đã có trong thiết kế) — đây là bộ dữ liệu huấn luyện về sau.
2. Khi có vài trăm lệnh có nhãn từ chuyên viên và từ các buổi tấn công thử: khớp trọng số luật bằng hồi quy logistic, giữ nguyên mã lý do.
3. Khi có vài nghìn: cây tăng cường trên chính các dữ kiện này, chạy bóng bên cạnh bảng điểm trước khi thay.
4. Hồ sơ theo giờ trong ngày của từng khách (phân phối von Mises của Bahnsen) khi tài khoản sống đủ lâu.
5. Mô hình chuỗi và đồ thị chỉ có nghĩa khi có đối tác cung cấp dữ liệu thật.

## Cập nhật benchmark local ngày 01/12/2026

Engine hiện tại là `risk-engine-v3`. Trọng số ở bảng luật phía trên là nguồn chuẩn: `CREDENTIAL_CHANGE` 20 điểm, `MANY_SESSIONS` 20 điểm (v2 là 30, khiến khách có 3 phiên bị hỏi OTP ở mọi lệnh), `AMOUNT_VS_SELF` 30 điểm với ngưỡng 9× trung vị cá nhân (các điều kiện mức tối đa vẫn áp dụng).

Benchmark 10.000 episode, seed `20261201`, giữ family locked test ngoài development/validation:

| Phạm vi locked test | Episode | Accuracy | Precision | Recall | F1 | FPR |
|---|---:|---:|---:|---:|---:|---:|
| Toàn bộ | 1.739 | 74,99% | 100,00% | 49,94% | 66,62% | 0,00% |
| Fraud-detection episode scope | 1.086 | 100,00% | 100,00% | 100,00% | 100,00% | 0,00% |

Scope fraud-detection loại 217 episode API-integrity và 436 episode thuộc 218 cặp attack/benign có facts/features giống hệt nhau. Vì vậy kết quả 100% chỉ áp dụng cho episode-level scope này; transaction-level recall toàn bộ là 37,48%, và transaction-level recall của scope là 50,00%. Không dùng số 100% làm điểm chung hoặc tuyên bố hiệu quả thực tế. Báo cáo đầy đủ và lệnh tái chạy ở [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md); benchmark phương pháp ở [evaluation/redteam-benchmark.md](evaluation/redteam-benchmark.md).

Giao diện chuyển tiền hiện có cảnh báo tiếng Việt cho step-up, verify, hold và block. Demo takeover 18.810.000₫ bị chặn, số dư không đổi; ảnh ở [màn khách hàng](evaluation/results/live-demo-optimized-20261201/account-takeover-v2/05-customer-decision.png) và dữ liệu quan sát ở [demo-evidence.json](evaluation/results/live-demo-optimized-20261201/account-takeover-v2/demo-evidence.json).
