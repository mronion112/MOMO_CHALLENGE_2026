# TechIn Bank · Phản biện và phương án nâng cấp

Bản soạn đêm 30/11/2026 trên commit `0cd3970`, trả lời hồ sơ review gửi Fable (`output/pdf/Nhip-An-ho-so-review-Fable.pdf`, chưa nằm trong git). Tài liệu gồm ba phần: hiện trạng, năm phát hiện xếp theo mức ảnh hưởng, và phương án nâng cấp chia hai chặng — trước hạn nộp và sau cuộc thi để đạt mức sản phẩm thị trường.

> Đây là review lịch sử trên commit nêu trên; các phát hiện phản ánh trạng thái lúc review, không phải toàn bộ trạng thái hiện tại. Báo cáo benchmark/UI mới nhất ở [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md), còn các giới hạn và nội dung chưa có dữ liệu người thật vẫn cần đọc cùng tài liệu này.

**Kết luận ngắn.** Phần lõi kỹ thuật (sổ cái, chống lặp, cách ly phiên, kiểm thử) đã ở mức tốt hơn nhiều bản dự thi. Ba điểm đang kéo bài xuống là: (1) chữ tiếng Việt vỡ dấu ngay tiêu đề trên Windows, (2) phần "AI" hiện tương đương hai ngưỡng cố định và chưa có một phiên người thật nào, (3) màn hỏi thêm nói ngôn ngữ hệ thống và không ghi lại câu trả lời của người gửi. Cả ba sửa được trong ngày 01/12 nếu không mở thêm phạm vi.

---

## 1. Hiện trạng đã kiểm

| Hạng mục | Kết quả kiểm trong phiên review này |
|---|---|
| Kho mã | 26 commit, nhánh `main` tại `0cd3970`. `role/ai` và `role/web` dừng ở `0337b37` (chậm 1 commit so với `main`). `main` còn một thay đổi chưa commit ở `evaluation/public-data-survey.md` (+15 dòng). |
| Kiểm thử tại máy | Sau `npm ci` và `npm run build`: `risk/test.mjs`, `evaluation/phase.mjs`, `scripts/smoke.mjs`, `android/qa/check.mjs` đều qua. |
| Bản web công khai | Đã chạy ở khung 375 × 812: tạo phiên, lệnh 6 triệu khi tắt đo → hỏi thêm → giữ → số dư còn 20 triệu → ca hiện ở bàn chuyên viên → đối chiếu ba chính sách. Luồng đúng như hồ sơ mô tả. |
| Ca rời ví 4 phút | Không chạy lại. Dùng kết quả đội đã ghi (240.063 ms, 20 → 18 triệu). |
| Android 0.2.0 | Chỉ đọc mã và chạy `android/qa/check.mjs`. Chưa cài APK lên thiết bị. |
| Dữ liệu người thật | 0 người, 0 phiên. Mốc quyết định 20:00 ngày 30/11 trong [KE-HOACH.md](KE-HOACH.md) mục 5 đã qua mà chưa có tập mù. |
| Hỏi Codex mặc định | **Không lấy được câu trả lời.** Cấu hình mặc định chọn `gpt-6.2-sol` (bị từ chối); chạy lại với `gpt-6-astra` thì máy chủ báo *"Your workspace is out of credits"*. Tôi không dùng ba lane business-01..03. Tám câu hỏi còn mở nằm ở mục 6. |

Thể lệ đọc lại từ trang BTC: hạn chính thức 23:59:59 ngày 03/12/2026, chỉ chấm bản nộp cuối, sản phẩm phải chạy đến 11/12. Ba tiêu chí: sáng tạo, chất lượng và độ hoàn thiện (BGK tự thử trực tuyến, "không chỉ là bản demo"), tiềm năng tác động. Đề bài yêu cầu AI là thành phần cốt lõi. BGK gồm CTO và các quản lý AI, Data, Engineering của MoMo. [Đề bài](https://techday.momo.vn/topic.html) · [Thể lệ](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf)

---

## 2. Năm phát hiện

### 2.1 Chữ vỡ dấu và chữ số kiểu cổ ở mọi tiêu đề và số tiền — *tái hiện*

- **Đường đi.** Mở trang trên Chromium/Windows, khung 375 px. Xem tiêu đề ví, thẻ "Một lần kiểm tra", rồi sang Bàn chuyên viên.
- **Thực tế.** "Chuyển tiê`n", "chă´c", "Một lầ`n kiểm tra", "Đố´i chiế´u trước", "Ca cầ`n đố´i chiế´u", "Chi tiế´t ca". Số tiền và số dư dùng chữ số kiểu cổ của Georgia nên "6.000.000" trông như "6.ooo.ooo".
- **Nguyên nhân đã khoanh.** Tôi dựng cùng chuỗi bằng bốn họ phông trên cùng máy: chỉ Georgia vỡ. Times New Roman, Cambria và Segoe UI đều hiển thị dấu liền và chữ số thẳng hàng. Lỗi nằm ở `--serif:Georgia,…` tại [web/style.css:2](web/style.css:2).
- **Hậu quả.** BGK nhiều khả năng mở bằng laptop Windows. Lỗi nằm ngay dòng đầu tiên họ đọc, trong một sản phẩm yêu cầu người dùng tin vào số tiền hiển thị.
- **Sửa nhỏ nhất.** Bỏ Georgia khỏi ngăn xếp: `--serif:Cambria,'Noto Serif','Times New Roman',serif`. Giữ được dáng chữ có chân, không thêm tệp phông.
- **Nghiệm thu.** Chụp lại sáu chuỗi trên ở Windows Chrome, Android Chrome, iPhone Safari. Không còn dấu rời; "0" trong số tiền cao bằng các chữ số khác.

Cùng đợt sửa, nâng cỡ chữ ở ≤520 px. Đo trên bản công khai: nhãn bước 9 px, phụ đề người nhận 9 px, mô tả đồng ý 11 px, câu đồng ý 12 px, nút chính 12 px, mã phiên 10 px. Mốc đề nghị: nội dung và nhãn nút ≥ 14 px, lời giải thích quyền thu thập và lý do hỏi thêm ≥ 15 px, chữ phụ ≥ 12 px.

### 2.2 "AI" hiện tương đương hai ngưỡng, và chưa có dữ liệu người thật — *suy luận từ mã, có chạy lưới*

- **Phép thử.** Giữ ngữ cảnh người nhận mới + dải trung bình, quét 2.613 điểm (xem lại 0–600 giây × sửa 0–12 lần) qua `assess()` hiện hành.
- **Thực tế.**
  - Luật "sửa ≥ 6 lần **hoặc** xem lại ≥ 150 giây" cho cùng quyết định với k-NN ở **98,2%** số điểm.
  - Không sửa lần nào thì chỉ bị hỏi khi nhìn màn xem lại từ 148 giây. Sửa từ 8 lần thì luôn bị hỏi.
  - Trong 47.034 tổ hợp có rời ví, hai số đo rời ví chỉ đổi quyết định ở **61** tổ hợp (0,13%). Sau bản v3.1, mô hình thực chất là hàm của hai biến.
  - Xác nhận sau 2 giây, không sửa: đi tiếp. Người bị dẫn dụ thao tác gọn sẽ lọt, đúng như đội đã ghi.
- **Hậu quả.** Câu hỏi "tắt AI thì quyết định nào đổi?" hiện có câu trả lời thật là: chỉ những người sửa rất nhiều hoặc dừng rất lâu, và một luật hai dòng làm được việc đó. BGK là người đang vận hành cơ chế tạm chặn theo hành vi của chính MoMo nên sẽ thấy ngay. Kết quả AUROC 0,49–0,50 trên bộ gõ phím công khai không cứu được điểm này vì nó đo một bài toán khác.
- **Sửa nhỏ nhất (không đổi quyết định mặc định).**
  1. Đưa phần k-NN có thật ra bàn chuyên viên: ba phiên tham chiếu gần nhất và hai số đo lệch nhiều nhất. `neighbors()` trong [risk/fit-core.js:22](risk/fit-core.js:22) đã tính sẵn `contributions` nhưng chưa nơi nào hiển thị. Đây là lời giải thích mà luật cứng không cho được.
  2. Chạy thí điểm nhỏ ngày 01/12 (mục 3, việc B) để thay 12 dòng tự tạo bằng phiên có đồng ý, và có ít nhất một bảng số có mẫu số.
  3. Nếu không kịp thí điểm: nói thẳng trên slide rằng mô hình đang ở chế độ minh họa, và đặt trọng tâm AI vào vòng học từ nhãn chuyên viên (mục 4, trụ B).
- **Nghiệm thu.** Trên cùng một mã ca, chuyên viên đọc được "phiên này khác bộ tham chiếu ở đâu" bằng số có đơn vị; slide có bảng nêu rõ số người, số phiên, tử số và mẫu số.

### 2.3 Màn hỏi thêm nói ngôn ngữ hệ thống và bỏ mất câu trả lời của người gửi — *tái hiện*

- **Đường đi.** Tắt đo → Người nhận mới → 6.000.000 ₫ → Xem lại → Xác nhận.
- **Thực tế.**
  - Dòng lý do đầu tiên là "Thiếu hoặc không hợp lệ dữ liệu hành vi; dùng chính sách ngữ cảnh." Người dùng chỉ không bật đo, nhưng câu chữ đọc như họ làm sai. Hai lý do còn bị lặp: một lần trong khung, một lần trong danh sách.
  - Câu "Có ai tự xưng là công an, ngân hàng…?" là một tiêu đề, không có lựa chọn Có / Không / Chưa chắc. Người gửi chỉ có ô tự cam kết "đã liên hệ độc lập".
  - Lựa chọn cuối của người gửi (`final_choice`) có lưu ở máy chủ nhưng `GET /v1/cases` không trả về, nên bàn chuyên viên hiện "Nhãn người dùng cung cấp: Chưa được cung cấp qua API v1".
  - Trước khi có đánh giá, nút chính đã là "Giữ giao dịch"; "Xác nhận và gửi hệ thống kiểm tra" đứng thứ ba trong sáu nút. Khung đồng ý đo nằm trên thẻ xem lại, đẩy số tiền xuống dưới màn hình đầu.
  - Từ nội bộ lọt ra giao diện: "pha", "API thử chỉ nhận nhóm người nhận", "ghi nhãn cảnh báo nhầm ở Bàn chuyên viên".
  - "Đang giữ" được mô tả vừa là "chờ xác minh" vừa là "trạng thái cuối".
- **Hậu quả.** Đây là khoảnh khắc sản phẩm tồn tại để phục vụ. Nghiên cứu Akesson mà đội đã dẫn cho thấy cách trình bày hành động tác động mạnh hơn lời cảnh báo; bản hiện tại lại dồn sáu hành động ngang hàng và một đoạn chữ kỹ thuật.
- **Sửa nhỏ nhất.**
  1. Tách lời cho người gửi khỏi lý do cho chuyên viên. Người gửi chỉ thấy một câu: "Đây là lần đầu bạn chuyển cho người này và số tiền trên 5 triệu đồng."
  2. Biến câu hỏi thành ba nút: **Có / Chưa chắc** → giữ lệnh và hiện hướng dẫn tự gọi kênh chính thức; **Không** → mở ô cam kết rồi mới cho tiếp tục. Không cần đổi API: "Có/Chưa chắc" dùng `choice: hold`, "Không" dùng `verified`.
  3. `GET /v1/cases` trả thêm `finalChoice`, `features`, `context` (chỉ thêm trường đọc). Bàn chuyên viên hiển thị "Người gửi chọn: giữ để kiểm tra / tự xác minh rồi chuyển / hủy".
  4. Trước đánh giá: nút chính là "Xác nhận chuyển tiền". Sau khi bị hỏi: nút chính là "Giữ lại để kiểm tra". Gom "Hủy" và "Tắt đo" xuống dạng liên kết.
  5. Đổi "Đang giữ" thành "Đã dừng để kiểm tra — tiền chưa rời ví".
- **Nghiệm thu.** Một người chưa biết sản phẩm đọc màn hỏi thêm trong 10 giây và nói lại được vì sao bị hỏi và phải làm gì; không còn từ "pha", "API", "dữ liệu hành vi" trên màn người gửi; mã ca ở bàn chuyên viên có dòng lựa chọn của người gửi.

### 2.4 Bàn chuyên viên trên điện thoại khó tới được ca — *tái hiện*

- **Thực tế.** Ở khung 375 px, bảng rộng 760 px trong vùng cuộn 338 px; nút "Xem ca" nằm ở x = 672–759, phải kéo ngang hơn 300 px mới thấy. Chi tiết ca chỉ có văn xuôi; bốn số đo đã lưu trong `features_json` không được hiển thị. Ô ghi chú không lưu. Nhãn đánh giá mặc định là "Cảnh báo nhầm" khi ca chưa có nhãn ([web/app.js:294](web/app.js:294)), tức gợi ý sẵn một kết luận. Người gửi tự đổi vai để duyệt ca của chính mình.
- **Hậu quả.** Video quay trên điện thoại sẽ lộ thao tác kéo ngang; BGK đóng vai chuyên viên không thấy "AI giúp gì cho tôi".
- **Sửa nhỏ nhất.** Dưới 520 px đổi bảng thành danh sách thẻ, cả thẻ là vùng bấm. Thêm bảng bốn số đo bằng giây và lần. Bỏ ô ghi chú hoặc lưu thật. Nhãn mặc định để trống "Chọn nhãn". Thêm một dòng nói rõ bản thử gộp hai vai trong một phiên, triển khai thật sẽ tách quyền.
- **Nghiệm thu.** Từ mã ca, người lạ mở được chi tiết trong ≤ 2 lần chạm, không kéo ngang ở 320 và 375 px.

### 2.5 Rủi ro ngày BGK chấm: giới hạn tạo phiên — *suy luận từ mã, cần kiểm trên bản public*

- **Căn cứ.** [api/worker.js:207](api/worker.js:207) giới hạn 30 phiên mới mỗi giờ theo `CF-Connecting-IP`, thiếu header thì dùng chung khóa `'local'`.
- **Hai kịch bản xấu.** (a) Nếu nền tảng Sites không chuyển header này, **mọi người dùng trên thế giới chung một hạn mức 30 phiên/giờ**. (b) Kể cả có header, BGK ngồi cùng văn phòng thường ra Internet qua một địa chỉ; mỗi cửa sổ ẩn danh, mỗi thiết bị là một phiên mới.
- **Hậu quả.** Người thứ 31 nhận "Đã tạo quá nhiều phiên". Theo tiêu chí hoàn thiện, đây là lỗi chặn.
- **Sửa nhỏ nhất.** Ghi log một lần xem header có tới không. Nâng trần lên vài trăm mỗi giờ; phiên vốn đã bị giới hạn 500 lệnh và 120 yêu cầu/phút nên trần tạo phiên không cần chặt. Nhân tiện thêm `Content-Security-Policy: default-src 'self'; frame-ancestors 'none'` cho trang HTML trong [scripts/build.mjs](scripts/build.mjs).
- **Nghiệm thu.** Từ một mạng, mở 40 cửa sổ ẩn danh trong 10 phút đều tạo được phiên. Chỉ chạy phép thử này **sau khi** đã nâng trần, để không tự khóa bản đang công khai.

---

## 3. Việc phải xong trước hạn

> **Cập nhật 01/12.** Việc 1–5 đã làm trên nhánh `claude/review-upgrade-plan-5f4d54`, đã commit; từ chiều 01/12 có trên GitHub và trong bản đã triển khai. Bốn bộ test tại máy qua; đã chạy lại luồng 6 triệu và bàn chuyên viên ở khung 320 và 375 px trên bản chạy tại máy. Khác với bảng: trần tạo phiên giữ 30 nhưng tính theo cửa sổ 6 phút (300/giờ) vì bảng `session_limits` có CHECK ≤ 30; câu trả lời Có và Chưa chắc đều lưu thành `hold`, chưa phân biệt được ở bàn chuyên viên. Còn lại: việc 6, 7, 8.

Mốc khóa tính năng theo kế hoạch gốc là 20:00 ngày 01/12, tức còn đúng một ngày làm sản phẩm. Thứ tự dưới đây là thứ tự ưu tiên; mỗi việc có điểm dừng nếu trễ.

| # | Việc | Vai | Ước lượng | Xong khi | Nếu trễ |
|---|---|---|---|---|---|
| 1 | Bỏ Georgia, nâng cỡ chữ ≤520 px | C | 1–2 giờ | Sáu chuỗi mục 2.1 liền dấu trên ba thiết bị | Chỉ đổi một dòng `--serif` |
| 2 | Màn hỏi thêm: câu chữ cho người gửi, ba nút trả lời, thứ bậc nút, bỏ từ nội bộ | C | 3 giờ | Nghiệm thu mục 2.3 | Giữ bố cục, chỉ thay câu chữ và nút chính |
| 3 | `GET /v1/cases` trả thêm `finalChoice`, `features`, `context`; nâng trần tạo phiên; thêm CSP; cập nhật `scripts/smoke.mjs` | A | 2 giờ | Smoke qua; bàn chuyên viên đọc được lựa chọn người gửi | Chỉ làm trần tạo phiên |
| 4 | Bàn chuyên viên: thẻ trên điện thoại, bảng bốn số đo, nhãn không chọn sẵn | C | 2–3 giờ | Nghiệm thu mục 2.4 | Chỉ thêm `position:sticky` cho cột "Xem ca" |
| 5 | Giải thích k-NN trong `/compare`: 3 phiên gần nhất, 2 số đo lệch nhất | B | 2 giờ | Hiện trên thẻ chính sách hiện hành; `risk/test.mjs` có assertion | Bỏ, giữ nguyên |
| 6 | Thí điểm nhỏ 14:00–18:00 ngày 01/12 | B + trưởng nhóm | 4 giờ, cần người | ≥ 8 người × 4 tác vụ qua URL công khai; bảng kết quả có mẫu số | Ghi "0 người" trên slide và dùng phương án 2.2 (3) |
| 7 | Triển khai lại, chạy `scripts/public_invoice.py`, thử trên 4G từ máy ngoài đội | A | 1 giờ | Hai ca chuẩn qua trên bản công khai sau khi sửa | Lùi về bản `0cd3970` |
| 8 | Bốn tệp nộp và rà tuyên bố | Trưởng nhóm + C | sáng 02/12 | PDF 1 trang, ZIP chạy từ thư mục sạch, slide ≤ 10 trang, MP4 ≤ 3 phút; README khai nguồn dữ liệu, thư viện, công cụ AI | — |

**Thí điểm (việc 6) làm thế nào cho gọn.** Thêm tham số `?nghiencuu=<mã>` để ví gắn mã người và mã tác vụ vào bản ghi; nhãn tác vụ do trưởng nhóm giữ ngoài hệ thống. Mỗi người làm hai tác vụ chính đáng (chuyển cho người quen; học phí có tra hóa đơn) và hai tác vụ theo kịch bản được hướng dẫn qua điện thoại. Sau buổi thử: lấy phiên chính đáng của nửa số người làm bộ tham chiếu mới, chấm nửa còn lại, báo số ca kịch bản được hỏi / tổng và số ca chính đáng bị hỏi / tổng, theo từng người. Tám người không cho ra tỷ lệ dân số; nó cho ra một câu trung thực hơn hẳn "12 dòng tự tạo".

**Không làm trước hạn.** Thêm tín hiệu mới, gọi LLM, đăng nhập và phân quyền, đồng bộ APK với bàn chuyên viên, tệp phông tự lưu, đổi `contracts/v1.md` theo hướng phá tương thích, đổi quyết định mặc định của `combined`.

**Ba việc bắt buộc và người phụ trách** (theo định dạng hồ sơ yêu cầu): **C** — việc 1, 2, 4 trong một nhánh `role/web`; **B** — việc 5, 6; **A** — việc 3, 7 và khóa bản.

**Câu trên slide.**
- *Giữ:* "Chúng tôi đã sửa một ca cảnh báo nhầm tái hiện được, và kiểm tra độc lập rằng lệnh bị giữ không ghi nợ."
- *Sửa:* mọi câu kiểu "AI phát hiện lừa đảo" → "Mô hình đo mức khác thường của thao tác trong ví; người gửi và chuyên viên là người quyết định."
- *Bỏ:* "khớp 135/135" nếu đặt cạnh từ "hiệu quả". Con số này chỉ chứng minh hai bản cài chạy cùng một hàm.

---

## 4. Lộ trình lên mức sản phẩm thị trường

Chặng này bắt đầu sau khi nộp. Từ 03/12 đến 11/12 thể lệ yêu cầu giữ nguyên sản phẩm và slide, nên chỉ nên luyện hỏi đáp và giữ dịch vụ chạy.

### 4.1 Khoảng cách so với thị trường

| Trụ | TechIn Bank hôm nay | Sản phẩm thị trường đang có | Khoảng cách |
|---|---|---|---|
| **A. Tín hiệu** | 4 số đo trong màn xem lại; "người nhận mới" suy từ nút người dùng chọn | Rủi ro phía người nhận (SIMO, đối chiếu tên chủ tài khoản — Vietcombank, BIDV, TPBank, Agribank, VIB đã hiển thị cảnh báo); cuộc gọi đang diễn ra (Revolut, Monzo, BioCatch Scams360); công cụ điều khiển từ xa; thiết bị mới; lịch sử của chính người dùng | Lớn nhất. Tín hiệu mạnh nhất về lừa đảo nằm ở người nhận và cuộc gọi, không nằm ở nhịp bấm |
| **B. Mô hình** | k-NN một lớp trên 12 dòng tự tạo; ngưỡng cố định | Mô hình có giám sát kết hợp hành vi + giao dịch + thiết bị; hồ sơ riêng từng khách (Featurespace); nhãn chuyên viên quay lại huấn luyện; chạy bóng và thử lại trên lịch sử trước khi bật (Adyen) | Chưa có dữ liệu, chưa có vòng học |
| **C. Can thiệp** | Một câu hỏi, giữ/hủy/tiếp tục; giữ là trạng thái cuối | Hỏi mục đích thanh toán rồi cảnh báo theo đúng kiểu lừa (Revolut); thời gian chờ 24 giờ có thông báo bước tiếp theo (ngân hàng Singapore); xác nhận qua người thân hoặc kiểm tra phụ (Monzo); tạm chặn kèm chỉ dẫn tới tổng đài (MoMo) | Có khung, thiếu thang ma sát và đường gỡ giữ |
| **D. Bàn xử lý ca** | Danh sách ca của chính phiên, so ba chính sách, một nhãn | Hàng chờ ưu tiên theo điểm, mã lý do xếp theo đóng góp, dòng thời gian, phân quyền, nhật ký kiểm toán, hai lớp nhãn (ý kiến ban đầu / đã xác minh), ngân sách cảnh báo | So sánh chính sách là điểm mạnh; phần còn lại chưa có |
| **E. Nền tảng** | Một Worker, cookie khách, D1, hợp đồng v1, chống lặp tốt | SDK web/Android/iOS, API máy chủ–máy chủ có khóa và chữ ký, đa khách hàng, webhook, SLO độ trễ, giám sát | Lõi giao dịch tốt; thiếu lớp tích hợp |
| **F. Bằng chứng** | Kiểm thử kỹ thuật; 0 người | Precision@K trên hàng chờ, tỷ lệ cảnh báo trên 1.000 lệnh, tỷ lệ lệnh hợp lệ bị bỏ dở, A/B có đối chứng | Chưa có số nào |
| **G. Tuân thủ** | Đồng ý mặc định tắt, chỉ gửi số tổng hợp, hết hạn 24 giờ | Thông tư 50/2024 Điều 15 (tiêu chí cảnh báo giao dịch bất thường), Quyết định 2345 (sinh trắc từ 10 triệu), Luật Bảo vệ dữ liệu cá nhân 91/2025 và Nghị định 356/2025 (đồng ý, hồ sơ đánh giá tác động) | Thiết kế tối thiểu dữ liệu là lợi thế; thiếu hồ sơ |

Số liệu tham chiếu công khai tìm được: SIMO đến 23/3/2026 có 149 đơn vị kết nối, 3,5 triệu cảnh báo, hơn 1,1 triệu giao dịch tạm dừng hoặc hủy ([VnEconomy](https://vneconomy.vn/canh-bao-gian-lan-thoi-gian-thuc-chan-hon-11-trieu-giao-dich-nghi-lua-dao.htm)). BioCatch tự công bố tỷ lệ cảnh báo 1% ([thông cáo](https://www.biocatch.com/press-release/biocatch-delivers-scams360)); đây là số của nhà cung cấp, chưa kiểm chứng độc lập. Không tìm thấy sản phẩm Việt Nam nào có bảng hỏi mục đích, thời gian chờ hay nhận biết cuộc gọi — đây là khoảng trống TechIn Bank có thể nhắm tới.

Lưu ý nguồn: phần đối chiếu thị trường và pháp lý ở bảng trên lấy từ một lượt khảo sát nhanh, nhiều mục qua nguồn thứ cấp (báo chí, tóm tắt luật). Trước khi đưa bất kỳ số hay điều khoản nào lên slide, đối chiếu lại với văn bản gốc.

### 4.2 Bốn chặng

**Chặng 1 · Bản cho đối tác thiết kế (4–6 tuần sau cuộc thi).** Mục tiêu: một kỹ sư fintech tích hợp được trong một ngày và một chuyên viên dùng được không cần hướng dẫn.

- *Can thiệp:* thang ma sát bốn bậc — không hỏi → nhắc tại chỗ → hỏi mục đích + cảnh báo theo kiểu lừa → giữ có thời hạn. Thư viện câu chữ cho năm kiểu lừa phổ biến ở Việt Nam (giả danh công an/ngân hàng, "tài khoản an toàn", việc nhẹ lương cao, đầu tư, tình cảm). Lệnh giữ có đường gỡ rõ ràng thay vì là trạng thái cuối.
- *Tín hiệu:* sổ người nhận thật theo ví — "mới" nghĩa là chưa từng chuyển thành công, không phải nút người dùng tự chọn. Lịch sử số tiền của chính người dùng. Trường `payeeRisk` để đối tác tự nạp kết quả SIMO hay đối chiếu tên.
- *Bàn xử lý ca:* đăng nhập và hai vai (chuyên viên, quản trị), hàng chờ xếp theo điểm, dòng thời gian từng ca, ghi chú được lưu, hai lớp nhãn, nhật ký ai đổi gì.
- *Nền tảng:* khóa API theo khách hàng, chữ ký yêu cầu, lược đồ đo có phiên bản, SDK web đóng gói từ `web/app.js` (phần đo hiện trộn chung với giao diện).
- *Dọn nợ kỹ thuật:* `web/app.js` đang ghi đè nhãn HTML lúc khởi động (dòng 474–494) và dùng lại id sai nghĩa (`signal-recipient-edits` thực ra hiển thị số lần bị ẩn); đưa nhãn đúng vào HTML. Tách lý do máy đọc (mã) khỏi câu chữ hiển thị trong `risk/index.js`.

**Chặng 2 · Chạy bóng với một đối tác (8–12 tuần).** Mục tiêu: có số đo trên giao dịch thật mà không can thiệp vào tiền.

- TechIn Bank chấm song song chính sách sẵn có của đối tác; chuyên viên gán nhãn những ca hai bên bất đồng. Cơ chế "phase chỉ quan sát" hiện có chính là mầm của khung chạy bóng — tổng quát hóa thành "chính sách thử thách" bất kỳ.
- Thay k-NN một lớp bằng mô hình có giám sát (cây tăng cường) trên ngữ cảnh + hành vi + người nhận, có hiệu chỉnh xác suất. Giữ k-NN làm lớp giải thích "phiên giống nhất".
- Báo cáo cố định hằng tuần: cảnh báo trên 1.000 lệnh đủ điều kiện, precision@K với K bằng số ca chuyên viên duyệt được mỗi ngày, số lệnh hợp lệ bị hỏi rồi bỏ dở, thời gian xử lý mỗi ca. Mọi số đều kèm mẫu số.
- Thử lại chính sách trên lịch sử trước khi đổi ngưỡng; ngân sách cảnh báo do đối tác đặt.
- Hồ sơ tuân thủ: đánh giá tác động xử lý dữ liệu, thời hạn lưu, quy trình xóa, đối chiếu Thông tư 50 Điều 15.

**Chặng 3 · Can thiệp thật có đối chứng (một quý).** Bật hỏi thêm cho một phần lưu lượng, so với nhóm đối chứng. Thêm SDK Android gốc với tín hiệu nền tảng: cuộc gọi đang diễn ra, chia sẻ màn hình, dịch vụ trợ năng lạ, Play Integrity. Đây là nhóm tín hiệu Revolut và Monzo dùng và chưa thấy ở sản phẩm Việt Nam nào. Hồ sơ riêng từng người dùng thay cho bộ tham chiếu chung. Kiểm tra thiên lệch theo nhóm: người lớn tuổi, người dùng công cụ trợ năng, mạng chậm.

**Chặng 4 · Vận hành ở quy mô.** SLO độ trễ chấm điểm (đề nghị p95 dưới 150 ms phía máy chủ; mục tiêu 800 ms hiện tại chỉ hợp bản thử), giám sát trôi dữ liệu, sổ đăng ký mô hình có checksum và người duyệt, đa khách hàng, tín hiệu phía nhận và dữ liệu chia sẻ giữa các tổ chức nếu có đối tác.

### 4.3 Thứ tự nên đầu tư

Nếu chỉ chọn ba thứ sau cuộc thi, theo mức đổi được kết quả trên mỗi công bỏ ra:

1. **Bảng hỏi mục đích + cảnh báo theo kiểu lừa.** Không cần dữ liệu, không cần đối tác, chưa sản phẩm Việt Nam nào có, và câu trả lời của người gửi chính là nhãn tốt nhất cho mô hình về sau.
2. **Rủi ro phía người nhận qua một trường mở.** Để đối tác nạp SIMO và đối chiếu tên; TechIn Bank chỉ việc kết hợp. Đây là tín hiệu mà mọi ngân hàng lớn đã dùng.
3. **Vòng học từ nhãn chuyên viên có thử lại.** Biến "so ba chính sách" từ màn trình diễn thành công cụ ra quyết định: gán nhãn → khớp lại → xem ca nào đổi → mới bật.

Tín hiệu nhịp thao tác nên ở vị trí bổ trợ. Luận văn Lund mà đội đã dẫn, kết quả 0,49–0,50 của chính đội và phép quét lưới ở mục 2.2 đều chỉ về cùng một hướng: hành vi đứng riêng yếu hơn ngữ cảnh.

---

## 5. Android

APK 0.2.0 là bản debug 24 KB, cài ngoài cửa hàng, xử lý hoàn toàn trên máy và không gửi ca lên bàn chuyên viên. Với tiêu chí "BGK tự thử trực tuyến", bản web là sản phẩm chính; APK nên được giới thiệu là minh họa tích hợp. Trước hạn chỉ cần chạy hai ca chuẩn trên một điện thoại thật và ghi phiên bản Android. Sau cuộc thi, thay vì nuôi hai bản giao diện, đóng gói bản web thành PWA để cài từ trình duyệt, và dành công sức Android cho SDK tín hiệu ở chặng 3.

---

## 6. Câu hỏi còn mở cho đội

Codex mặc định hết hạn mức nên các câu sau chưa có trả lời; câu 1–3 ảnh hưởng trực tiếp tới lịch ở mục 3.

1. Bốn tệp nộp đã có bản nháp nào, nằm ở đâu?
2. Còn tuyển được người thử cho chiều 01/12 không, bao nhiêu người?
3. Triển khai lại bản công khai mất bao lâu, lùi bản bằng cách nào, hạn mức Sites và D1 có giữ được tới 11/12?
4. Nền tảng Sites có chuyển `CF-Connecting-IP` tới Worker không?
5. "Bộ mô phỏng" mà APK tích hợp qua ID là gì, ai phụ trách, buổi ghép 21:00 ngày 01/12 đã chốt chưa?
6. Thay đổi chưa commit ở `evaluation/public-data-survey.md` có định đưa vào bản nộp không?
7. APK đã chạy trên điện thoại thật nào chưa?
8. Hạn mức Codex của ba lane business còn đủ cho ngày 01/12 không? Lane mặc định đã hết.
