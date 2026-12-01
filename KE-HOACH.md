# Kế hoạch dự thi MoMo Tech Contest 2026

**Quyết định đề xuất.** Làm **TechIn Bank**, công cụ để đội chống gian lận của ví điện tử thử và xử lý cảnh báo ngay trước bước xác nhận chuyển tiền. Sản phẩm gồm một API đánh giá phiên thao tác, một luồng chuyển tiền bằng số dư thử để trải nghiệm trên điện thoại, và một bàn xử lý ca. Giám khảo có thể tạo phiên mới hoặc đưa phiên của mình vào API, xem căn cứ, ra quyết định và kiểm tra kết quả. Chủ đề chính là **Chống lừa đảo**. Chủ đề bổ trợ là **An ninh mạng**.

**Hạn đội tự đặt là 18:00 thứ Tư 02/12/2026, giờ Việt Nam.** Thể lệ công bố hạn chính thức **23:59:59 thứ Năm 03/12/2026**, yêu cầu duy trì sản phẩm đến hết **11/12**. Đăng ký đội 2–3 người đã đóng ngày 27/11. Việc đầu tiên của trưởng nhóm là đối chiếu email xác nhận, quyền nộp bài và FAQ chính thức. Kế hoạch giả định đội đã đăng ký, có ít nhất một tài khoản hosting dùng được và có thể mời người thử trong hai ngày tới. Ba tài khoản Codex là ba luồng phát triển. [Thể lệ, điều 6–19](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf) · [Đề bài](https://techday.momo.vn/topic.html)

**Thứ tự ưu tiên.** Cuối ngày 29/11 phải có đường dẫn công khai để người ngoài tự tạo một ca. Cuối ngày 30/11 phải biết tín hiệu hành vi có giúp đưa ra quyết định tốt hơn hay chỉ có ích cho người duyệt ca. Tối 01/12 khóa sản phẩm và số liệu. Ngày 02/12 dành cho kiểm tra bài nộp và nộp sớm. Ba prompt và lệnh PowerShell nằm trong [sổ vận hành CLI](CHAY-3-CLI.md).

## 1. Khảo sát và hệ quả đối với sản phẩm

**Điểm nhóm cần chứng minh sau khi khảo sát quốc tế.** Adyen đã cho thử luật trên dữ liệu lịch sử và Stripe có hàng chờ ưu tiên. Với TechIn Bank, hãy trình diễn hai phiên chuyển tiền tiếng Việt có cùng người nhận mới và dải tiền, theo dõi từ thao tác → câu hỏi → lựa chọn của người gửi → sổ cái → đánh giá của chuyên viên. Báo cả ca chính đáng bị gián đoạn và ca bị dẫn dụ mà mô hình bỏ sót. Phép thử chính sách chỉ ước tính hành động mà phần mềm sẽ đề nghị. [Adyen](https://docs.adyen.com/risk-management/configure-your-risk-profile/custom-rules/) · [Stripe](https://docs.stripe.com/radar/transaction-reviews) · [Khảo sát quốc tế và bốn nghiên cứu](KHAO-SAT-QUOC-TE.md)

| Phát hiện | Bằng chứng và giới hạn | Quyết định cho đội |
|---|---|---|
| Người dùng có thể tự xác nhận một lệnh chuyển tiền do bị dẫn dụ | Báo cáo EBA–ECB cho thấy việc thao túng người trả tiền chiếm 74% **giá trị chuyển khoản gian lận** trong phạm vi báo cáo năm 2024. Đây là số liệu châu Âu. Ở Việt Nam, Bộ Công an đã ghi nhận trường hợp giả danh công an yêu cầu chuyển tiền để “bảo vệ” tài khoản. [EBA–ECB, tr. 19](https://www.eba.europa.eu/sites/default/files/2025-12/1709846a-84d9-47cf-86a0-b155efb34d66/EBA%20and%20ECB%20Report%20on%20Payment%20Fraud.pdf) · [Ca tại Cao Bằng](https://bocongan.gov.vn/bai-viet/kip-thoi-ngan-chan-vu-gia-danh-cong-an-lua-120-trieu-dong-1784555894) | Chọn một tình huống dễ hiểu trong 20 giây đầu video. Người gửi là chính chủ và đang được yêu cầu chuyển cho người mới. |
| Cảnh báo hành vi trước giao dịch đã có trên thị trường | MoMo công bố đã dùng tín hiệu hành vi để tạo khoảng dừng trước giao dịch. BioCatch mô tả kết hợp dữ liệu hành vi, giao dịch và thiết bị. Thông tin của nhà cung cấp mô tả tính năng của họ. [MoMo](https://www.momo.vn/tin-tuc/thong-cao-bao-chi/momo-cung-chinh-phu-xay-dung-phan-xa-kiem-truoc-8964) · [BioCatch](https://www.biocatch.com/social-engineering-scam-detection) | Điểm đội cần chứng minh là **người vận hành xem lại được quyết định**. Họ đổi một điều kiện, thấy ca nào đổi cách xử lý và nhận ra một ca chính đáng bị làm phiền. |
| Nhịp thao tác có tín hiệu, mức đóng góp phụ thuộc bối cảnh | Luận văn thạc sĩ tại Lund phân tích khoảng 70.000 phiên checkout Thụy Điển cùng Trustly. Đặc trưng hành vi riêng yếu hơn đặc trưng ngữ cảnh. Bổ sung hành vi có ích cho một số cấu hình. Một số bước của phiên bị dẫn dụ diễn ra chậm hơn. Cần thêm ca gian lận được xác nhận để kiểm chứng. [Nghiên cứu gốc](https://lup.lub.lu.se/student-papers/record/9233794) | Đo cả gián đoạn và thao tác sửa. So sánh trên cùng các phiên với phương án chỉ dùng ngữ cảnh. Tuyệt đối tránh quy kết ai đang bị ép từ tốc độ bấm. |
| Cách thiết kế hành động sau cảnh báo ảnh hưởng đến quyết định của người dùng | Thí nghiệm trên giao diện ngân hàng của Akesson và cộng sự cho thấy thay đổi cách trình bày hành động có tác động lớn hơn các cảnh báo thông thường trong điều kiện thí nghiệm. [Nghiên cứu gốc](https://www.nottingham.ac.uk/cedex/documents/papers/cedex-discussion-paper-2023-08.pdf) | Đặt “Dừng để tự xác minh” và “Quay lại kiểm tra người nhận” ngay tại bước xác nhận. Đo xem người thử có hiểu và hoàn thành bước đó hay không. |
| Tín hiệu quan sát phụ thuộc nơi tích hợp | Trình duyệt nhận sự kiện của tài liệu đang chạy. Một trang bị ẩn có thể do đổi tab, khóa màn hình hoặc chuyển ứng dụng. iOS cô lập ứng dụng. Android có tín hiệu Play Integrity riêng về môi trường có khả năng điều khiển/chụp màn hình. [W3C Pointer Events](https://www.w3.org/TR/pointerevents3/) · [MDN về trạng thái hiển thị](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event) · [Apple Platform Security](https://support.apple.com/en-sg/guide/security/sec15bfe098e/web) · [Google Play Integrity](https://developer.android.com/google/play/integrity/overview) | Quan sát trong luồng của đội hoặc luồng bên tích hợp chủ động gửi sự kiện. Không cần đọc SMS, clipboard, ứng dụng nền, lịch sử cuộc gọi hay tọa độ ngón tay. Phiên web chỉ báo được khoảng gián đoạn quan sát được. |
| BTC chấm sáng tạo, hoàn thiện và tiềm năng tác động | Điều 18 công bố ba tiêu chí và giao BGK thống nhất cách tính điểm chi tiết. [Thể lệ](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf) | Minh chứng tương ứng là thử lại chính sách trên cùng ca, URL để tự dùng từ đầu đến cuối, và một ví dụ tích hợp API cùng phép đo thời gian xử lý. |

## 2. Bốn hướng đã cân nhắc và sáu vòng phản biện

| Hướng | Lợi thế | Điều có thể làm hỏng bài dự thi | Quyết định |
|---|---|---|---|
| Ứng dụng theo dõi toàn điện thoại | Bám sát ý tưởng ban đầu, có câu chuyện bảo vệ cá nhân | Quyền truy cập tùy hệ điều hành, khó cho BGK tự cài và thử trên máy bất kỳ. Muốn giữ tiền ở ví khác còn cần quyền từ hệ thống thanh toán. | Để sau cuộc thi dưới dạng tích hợp với đối tác Android. |
| Trợ lý đọc tin nhắn do người dùng tự dán | Có thể ra mắt nhanh, hữu ích cả khi chưa có đối tác | Người dùng phải chủ động nhận ra nghi vấn và rời luồng. Đội còn phải xử lý nội dung nhạy cảm. | Cắt khỏi bản nộp. |
| Ví thử tự bật cảnh báo hành vi | Trải nghiệm điện thoại dễ hiểu, có thể kiểm tra hiệu ứng trước xác nhận | Chồng lấn với tính năng MoMo đã công bố. Chỉ có vài nút phát lại dễ thành bản diễn. | Dùng làm bề mặt trải nghiệm cho sản phẩm API. |
| API trước xác nhận và bàn xử lý ca | Người dùng tự tạo đầu vào, fintech tích hợp được vào checkout, chuyên viên kiểm tra và thử lại cùng ca | Đòi hỏi dữ liệu tham chiếu đáng tin và một luồng công khai đủ đơn giản | Chọn. Chỉ làm một hành động được bảo vệ là xác nhận chuyển tiền. |

| Vòng | Phản biện mạnh nhất | Thay đổi thiết kế và cách bác bỏ giả thuyết |
|---|---|---|
| 1 · Người gửi | “Tôi chuyển học phí lần đầu, số tiền lớn. Vì sao bị giữ?” | Chạy ca học phí cùng số tiền và cùng loại người nhận với ca bị thúc giục. Một dấu hiệu đơn lẻ không đủ giữ lệnh. Người gửi có đường tự kiểm tra và tiếp tục giao dịch chính đáng. |
| 2 · Kỹ sư mobile | “Đổi tab để tra hóa đơn trông hệt đổi tab đi nghe hướng dẫn.” | Ghi nhận thời gian trang bị ẩn dưới dạng tổng hợp. Chỉ dẫn nguyên nhân khi chính người dùng cung cấp. Thử cả ca tra hóa đơn, bàn phím và phiên thiếu sự kiện. |
| 3 · Nhà khoa học dữ liệu | “Mô hình học lại cách nhóm dựng kịch bản. Một luật cũng làm được.” | Khóa bộ kiểm tra độc lập theo người và biến thể kịch bản. Hai phương án nhận đúng cùng ngữ cảnh. Công bố cả ca mô hình làm tệ hơn. |
| 4 · Chuyên viên vận hành | “Một danh sách điểm số chỉ cho tôi thêm việc.” | Mỗi ca có hai quan sát, phiên tham chiếu, hành động đã xảy ra và một quyết định cần ghi. Bấm so sánh hai chính sách thấy ngay ca nào sẽ thêm/bớt bước kiểm tra. Đo thời gian đi đến quyết định đúng. |
| 5 · Giám khảo | “Tôi mở link, bấm kịch bản 2 thì chắc chắn màn hình đỏ?” | Mặc định mở **Tạo phiên mới**. API nhận đầu vào tự chọn, tính điểm khi nhận yêu cầu. Ca mẫu gắn nhãn riêng. Một yêu cầu mới phải đọc lại được sau khi tải lại trang và quan sát được qua API. |
| 6 · Người phụ trách quyền riêng tư và phát hành | “Mỗi giám khảo dùng chung tài khoản sẽ thấy hồ sơ của người trước. Hết quota AI thì sao?” | Mỗi khách có không gian riêng và quyền thử theo không gian đó. Chỉ lưu đặc trưng đã làm thô, xóa theo hạn. Mô hình suy luận bên trong dịch vụ, đóng gói cùng phiên bản phát hành. Kiểm tra bằng hai cửa sổ ẩn danh độc lập và chạy lại sau khi đóng CLI. |

## 3. Luồng sản phẩm phải hoàn thiện

**Người dùng chính** là chuyên viên chống gian lận xử lý danh sách giao dịch sắp xác nhận. **Người hưởng lợi** là người gửi tiền trên điện thoại. **Người tích hợp** là kỹ sư phụ trách checkout. Bàn làm việc chỉ có hàng ca, chi tiết ca và nút so sánh chính sách. Luồng điện thoại chỉ có người nhận, số tiền, xem lại, xác nhận hoặc dừng. Dùng thương hiệu của đội và người nhận hư cấu.

1. Giám khảo mở URL bằng điện thoại hoặc desktop, chọn “Tạo phiên mới”. Máy chủ cấp không gian riêng và số dư thử. Có thông báo ngắn về dữ liệu tổng hợp và lựa chọn dùng luồng cơ bản khi từ chối ghi thao tác.
2. Người gửi chọn người nhận, nhập số tiền, có thể quay lại sửa rồi mở màn hình xem lại. Ứng dụng cộng dồn sự kiện ngay trên máy. Khi người gửi bấm xác nhận, máy chủ đánh giá **trước khi ghi sổ**.
3. Khi ngữ cảnh và nhịp thao tác cần xem lại, hệ thống đặt một câu hỏi có thể hành động, ví dụ “Có ai yêu cầu bạn chuyển khoản để bảo vệ số tiền này không?”. Cho phép dừng, quay lại và tự xác minh qua kênh người dùng đã biết. Khi có xác nhận đang bị dẫn dụ hoặc người gửi chọn dừng, lệnh giữ trạng thái chờ/hủy và số dư thử giữ nguyên.
4. Chuyên viên mở ca vừa tạo. Màn hình phân biệt quan sát của hệ thống, câu trả lời của người gửi và quyết định của chuyên viên. Họ có thể ghi “Đã đối chiếu”, “Cần liên hệ lại” hoặc “Có thể cảnh báo nhầm”. Bản so sánh chính sách chỉ tính lại trên bản sao, giữ nguyên quyết định lịch sử.
5. Kỹ sư có thể cấp token giới hạn riêng trong không gian thử, tự gửi một hồ sơ phiên bằng JSON và tra lại kết quả. API thực hiện đánh giá dữ liệu tự cung cấp ngay hôm nay. Trong ví thử, quyết định được thực thi trên sổ cái nội bộ. Để can thiệp vào tiền thật, nhà cung cấp ví phải tích hợp ở phía máy chủ của họ.

**Bốn ca nghiệm thu**, ngoài đường tự do mặc định.

| Ca | Thao tác và ngữ cảnh | Trạng thái mong đợi |
|---|---|---|
| Chuyển cho người quen | Người nhận cũ, số tiền thông thường, nhịp ổn định | Hoàn tất đúng một lần, thấy số dư/biên nhận thử. |
| Tự bảo vệ trước lời dụ chuyển tiền | Người nhận mới, có gián đoạn và quay lại. Người gửi tự xác nhận có yêu cầu chuyển để bảo vệ tiền | Có đường dừng ngay cả khi mô hình bỏ sót. Khi giữ, yêu cầu xác nhận và thử lại đều không ghi nợ. Bàn vận hành thấy đúng lý do. |
| Cùng số tiền, mục đích chính đáng | Người nhận mới, người gửi chuyển học phí và tra lại hóa đơn. Có thể chậm hoặc dùng bàn phím | Cho phép kiểm tra rồi hoàn tất. Chuyên viên đánh dấu cảnh báo quá mức và xem lại căn cứ. |
| Thiếu dữ liệu hoặc mất kết nối | Từ chối telemetry, thiết bị chỉ có bàn phím, mất mạng ngay lúc xác nhận, hoặc mô hình không tải được | Hiện rõ “chưa đủ dữ liệu hành vi” nếu phù hợp. Mất kết nối thì tra trạng thái cũ trước khi thử lại. Không hiện thông báo thành công khi kết quả chưa rõ. |

## 4. Đặc tả giao giữa ba vai

**Chọn một ứng dụng TypeScript**. React/Vite phục vụ web, Cloudflare Worker nhận API và chạy mô hình nhỏ, D1 lưu lệnh, quyết định và nhật ký. Python hoặc TypeScript chỉ chạy ngoại tuyến để xây bộ tham chiếu. Ghi phiên bản, số liệu chuẩn hóa, ngưỡng và tập tham chiếu đã làm thô vào một artifact có checksum. Một URL cho web và API giảm lỗi tích hợp. Kiểm tra gói hosting, hạn mức và quyền triển khai của đội ngay đêm đầu. [Workers và static assets](https://developers.cloudflare.com/workers/static-assets/) · [D1](https://developers.cloudflare.com/d1/) · [Hạn mức Workers](https://developers.cloudflare.com/workers/platform/limits/)

| Bề mặt | Hợp đồng v1 để A, B, C làm song song |
|---|---|
| Dữ liệu thao tác | Chỉ bốn đặc trưng trước quyết định. Thời gian **hiển thị** tại bước xem lại, số lần quay lại sửa, số lần trang bị ẩn, tổng thời gian bị ẩn. Thời gian dùng ms, làm thô theo giây và chặn giá trị cực đại. Dùng đồng hồ đơn điệu. Thiếu là `null`, giá trị đo được bằng 0 là `0`. |
| Ngữ cảnh | `newPayee` và `amountBand` do ví tích hợp cung cấp. Trong ví thử, máy chủ suy ra từ lệnh và dữ liệu người nhận thử. Mốc tiền theo dải là quy ước vận hành của ví thử. Người gọi API đánh giá độc lập tự khai hai trường này. |
| Đánh giá | `POST /v1/assessments` nhận `schemaVersion, context, features`. Trả `assessmentId, action, coverage, reasons[], modelVersion, policyVersion`. `action` ở bước này chỉ là `continue` hoặc `verify`. `coverage` mô tả đủ/thiếu tham chiếu. `GET /v1/assessments/:id` chỉ đọc được trong không gian đã tạo. |
| Chuyển tiền thử | `POST /v1/transfers` tạo lệnh. `POST /v1/transfers/:id/confirm` ràng buộc lệnh, phiên, phiên bản dữ liệu và khóa chống lặp. Máy chủ tự đánh giá hoặc dùng đánh giá còn hiệu lực gắn đúng lệnh. Sửa số tiền/người nhận làm hết hiệu lực quyết định cũ. |
| Sau cảnh báo | `POST /v1/transfers/:id/respond` ghi lựa chọn tự kiểm tra, dừng hoặc hoàn tất bước xác minh theo chính sách. Lệnh `held` có thể hủy. Muốn chuyển tiếp sau khi ca bị giữ thì tạo lệnh mới sau xác minh. Bản dùng thử không giải phóng lệnh cũ bằng một lần bấm của chuyên viên. |
| Ca vận hành | `GET /v1/cases`, `POST /v1/cases/:id/review`, `POST /v1/cases/:id/compare`. So sánh tối thiểu hai chính sách đóng phiên bản trên cùng ảnh chụp đầu vào trước quyết định. Lưu lý do đánh giá nhầm tách khỏi nhãn sự thật. |
| Dữ liệu lưu | Mã không gian ngẫu nhiên, nhóm ngữ cảnh, bốn số tổng hợp, quyết định, phiên bản, nhãn nguồn và thời điểm. Không lưu nội dung gõ, số điện thoại, số tài khoản hay mã xác thực. Hạn đề xuất cho phiên của khách là 24 giờ, có xóa ngay trong giao diện. Ca mẫu có nhãn cố định và được tạo lại riêng cho từng khách. |
| Lỗi và nhất quán | Phân biệt đầu vào sai, ngoài phạm vi truy cập, lệnh đã đổi và lỗi dịch vụ. Một giao dịch ghi sổ phải nguyên tử với chuyển trạng thái và ghi nhận khóa chống lặp. Khi dịch vụ quyết định lỗi, ví thử giữ lệnh chờ và cho tra cứu/thử lại. API độc lập trả trạng thái lỗi rõ ràng. |

Ví dụ **đầu vào do người tích hợp gửi**. Đây là dữ liệu minh họa hợp đồng, chưa phải điểm hoặc kết quả đo.

```json
{
  "schemaVersion": 1,
  "context": { "newPayee": true, "amountBand": "medium" },
  "features": {
    "reviewVisibleMs": 9000,
    "editReturns": 2,
    "hiddenCount": 1,
    "hiddenMs": 14000
  }
}
```

Mốc chốt hợp đồng là commit đầu của A. Gói `contracts/` định nghĩa kiểu, enum, lý do và ba cặp request/response mẫu. B chỉ xuất hàm thuần `assess(input, artifact, policy)`. C dùng cùng hợp đồng và có bộ giả lập trong môi trường phát triển đến khi A giao endpoint. Hệ thống phát hành chỉ cho kết quả từ API và mô hình đã đóng phiên bản.

## 5. AI, dữ liệu và tiêu chí giữ hoặc bỏ tự động can thiệp

**Câu hỏi khoa học** là liệu độ lệch của cả phiên so với nhóm tham chiếu có giúp chọn đúng lúc hỏi thêm, khi đã biết người nhận mới và dải số tiền. Đầu ra của mô hình là độ khác thường của thao tác. Suy luận về ý định thuộc về người dùng và chuyên viên. Phiên đầu tiên của giám khảo dùng tham chiếu nhóm có ghi rõ nguồn.

- **Mô hình.** Dùng phương pháp ba láng giềng gần nhất (k-NN) trên các phiên tác vụ bình thường đã đồng ý chia sẻ. Làm thô các giá trị, biến đổi log cho thời gian, chuẩn hóa theo median/IQR chỉ từ tập huấn luyện, bỏ chiều hằng. Tính khoảng cách trung bình đến ba tham chiếu gần nhất. Khi số liệu quá ít hoặc có dưới ba đặc trưng hợp lệ thì bỏ qua điểm hành vi. Không đưa số tiền, loại kịch bản hoặc câu trả lời sau cảnh báo vào mô hình hành vi. Lưu hai chênh lệch lớn nhất giữa phiên và nhóm tham chiếu để chuyên viên đọc. [Phương pháp láng giềng gần nhất](https://scikit-learn.org/stable/modules/generated/sklearn.neighbors.NearestNeighbors.html)
- **Hai chính sách để so.** Bản đối chứng hỏi thêm khi người nhận mới **và** số tiền thuộc dải cao. Bản kết hợp còn có thể hỏi khi người nhận mới ở dải trung bình và phiên lệch đáng kể. Chọn ngưỡng trên tập hiệu chỉnh cùng ngân sách cảnh báo đã thống nhất. Cả hai luôn có nút tự dừng. Câu trả lời xác nhận đang bị dẫn dụ có thể giữ lệnh theo chính sách. Ghi riêng nguồn quyết định là mô hình, ngữ cảnh hay người gửi.
- **Tại sao chọn mô hình nhỏ.** Kỹ sư có thể mang mẫu tham chiếu về xây lại bằng các phiên checkout của mình. Chuyên viên có phiên đối chiếu cụ thể. Có thể chạy trong Worker khi BGK dùng thử mà không cần phiên Codex, GPU hay dịch vụ LLM. Deep learning theo chuỗi và nhận diện sinh trắc học cần loại dữ liệu mà đội chưa có.
- **Thu dữ liệu từ 29/11.** Mục tiêu 16 tình nguyện viên, khoảng 8–12 phút/người, bốn tác vụ/người. Tám người huấn luyện thực hiện bốn tác vụ chính đáng mỗi người (32 phiên). Bốn người hiệu chỉnh và bốn người kiểm tra mù mỗi người làm hai tác vụ chính đáng, hai tác vụ theo tình huống (16 + 16 phiên). Đổi thứ tự, đa dạng thiết bị, có ca tra hóa đơn và thao tác bàn phím. Người thử biết đang tham gia mô phỏng. Tình huống mô tả mục tiêu và bối cảnh, để người thử tự chọn cách thao tác.
- **Ngăn rò nhãn.** Trưởng nhóm giữ nhãn của tập mù và biến thể câu chuyện chưa dùng. Tách theo người trước khi fit, cất nhãn nghiên cứu ngoài payload chấm điểm, chỉ mở sau khi khóa ngưỡng và phiên bản. Bài test tích hợp dùng dữ liệu tổng hợp có gắn nhãn nguồn. Chỉ số từ các tác vụ mô phỏng phải ghi “trong thử nghiệm có hướng dẫn”, kèm số người và số phiên.
- **Quyền sử dụng.** Phiên dùng thử thường hết hạn sau 24 giờ. Luồng nghiên cứu có đồng ý riêng cho đặc trưng đã làm thô và việc dùng lại đến hết Techday. Tách mã người tham gia dùng để chia tập khỏi model và bài nộp. Chỉ đưa dữ liệu được phép tái phân phối vào ZIP, cung cấp pipeline và dữ liệu ví dụ cho phần còn lại. Thỏa thuận cho dữ liệu nghiên cứu nội bộ và quyền phân phối artifact trong bài thi phải ghi riêng. Nếu tình nguyện viên chỉ đồng ý cho nghiên cứu nội bộ, B gom các phiên theo nhóm ít nhất ba người và chỉ xuất thống kê nhóm đã rà soát quyền sử dụng. Huấn luyện, hiệu chỉnh và đo lại bằng đúng artifact sẽ nộp. Trưởng nhóm ghi nguồn, phạm vi, thời hạn và cách xử lý yêu cầu xóa vào README.

| Phép đo | Cách tính trước khi mở tập mù | Điều đội quyết định từ kết quả |
|---|---|---|
| Giá trị bổ sung của AI | Lập bảng đối chứng và kết hợp trên đúng các lệnh trước khi hỏi. Ghi số tình huống cần xác minh được hỏi / tổng tình huống, số tác vụ chính đáng bị hỏi / tổng chính đáng, và cặp ca thay đổi. Tách ra các ca người gửi tự dừng. | Mục tiêu thử nghiệm nhỏ là thêm ít nhất một ca cần xác minh được hỏi, với tối đa một ca chính đáng bị hỏi thêm. Báo cáo cả tử số/mẫu số. Không ngoại suy tỷ lệ dân số từ 8 ca mỗi loại trong tập mù. |
| Mô hình thực sự tham gia | Gửi hai phiên có cùng ngữ cảnh, thay đặc trưng bằng dữ liệu đã quan sát. Tắt riêng thành phần hành vi, so hành động và thứ tự hàng ca. Thử một phiên thiếu dữ liệu. | Ghi mã ca có thể chạy lại. Loại mọi đường tắt dùng tên kịch bản hoặc nút trên giao diện để tạo quyết định. |
| Chất lượng can thiệp | Người thử tự chọn bước tiếp theo, giải thích được lý do cảnh báo bằng lời riêng. Đếm người thành công/tổng, ghi số ca chính đáng vẫn hoàn tất. | Sửa câu chữ khi người thử hiểu nhầm là tiền đã mất hoặc hệ thống đang cáo buộc họ. |
| Công việc của fintech | Mời 2–3 người đóng vai chuyên viên, ưu tiên có người từng làm vận hành. Mỗi người xử lý hai ca tương đương, đổi thứ tự giữa bản chỉ có log và bản có đối chiếu. Ghi thời gian, quyết định đúng theo đáp án và lỗi. | Chỉ báo kết quả quan sát được. Nếu dùng sinh viên đóng vai, ghi rõ. Nếu ít người, trình bày từng cặp thời gian. |
| Chất lượng vận hành | 30 lần gọi từ client đến API sau khi nóng, thêm thời gian lần mở đầu riêng. Mục tiêu p95 đánh giá < 800 ms. Hai khách độc lập, gửi xác nhận lặp, tải lại ca, từ chối thu thập, lỗi mạng và sử dụng bằng bàn phím đều phải qua. | Ghi môi trường, kết quả thật và bất kỳ lỗi còn lại. Mọi lỗi trừ tiền hai lần, giữ mà vẫn ghi nợ hoặc lộ ca khách khác đều chặn phát hành. |

**Điểm quyết định 20:00 ngày 30/11.** Nếu tập mù ủng hộ cách hỏi thích ứng, dùng nó trong ví thử và công bố số liệu giới hạn ở thử nghiệm. Nếu AI thêm cảnh báo nhầm quá mục tiêu hoặc chưa đủ người thử, giữ chính sách ngữ cảnh cho ví, chạy mô hình ở chế độ quan sát. Khi đó **sản phẩm chính là công cụ AI xếp và đối chiếu ca cho chuyên viên**, vẫn nhận được phiên mới qua API. Giao diện phải ghi rõ chính sách nào đang can thiệp và chính sách nào chỉ được thử lại. Nếu cả việc ưu tiên ca cũng chưa giúp người thử, công bố giới hạn đó, giữ chức năng so sánh và trình bày kết quả thí điểm trung thực.

## 6. Lịch giao việc đến khi nộp

**Phép thử bổ sung cho mốc 30/11.** Trước khi mở nhãn của 16 phiên thử mù dự kiến, chốt ba lượt duyệt, cùng thứ tự phá hòa độc lập với nhãn và cùng tập phiên cho hai cách xếp. B báo số ca cần kiểm chứng trong ba ca đầu và mã ca được đưa lên/bị đẩy xuống. C ghi riêng giao dịch hợp lệ bị hỏi thêm, hoàn tất và bỏ dở. A phân biệt hành động thật với đề xuất từ bản chạy lại. Thêm một cặp đầu vào giống hệt nhưng khác ý định để kiểm tra rò nhãn và cho thấy giới hạn quan sát. [Giao thức và các ca kiểm chứng](KHAO-SAT-QUOC-TE.md)

Giờ trong bảng là GMT+7. Đêm 28/11 chỉ cần một lượt khởi động 45–60 phút. Nếu đã muộn, chuyển phần chưa xong sang 08:00 ngày 29/11. Các việc cần người thật được tách khỏi việc CLI có thể tiếp tục làm.

| Mốc | A · nền tảng và tích hợp | B · AI và đánh giá | C · sản phẩm và kiểm thử | Trưởng nhóm và cổng nghiệm thu |
|---|---|---|---|---|
| Đêm 28/11 · 45–60 phút | Chốt schema, cấu trúc repo, mẫu dữ liệu và quyền hosting. Đưa URL kiểm tra lên khi có quyền | Viết giao thức thu mẫu, baseline và ca phản chứng cùng số tiền | Vẽ luồng điện thoại và bàn xử lý, nội dung xin đồng ý và trang thu phiên ngắn | Kiểm tra đăng ký. Chốt tên tạm, nguồn lực hosting, danh sách người có thể thử. A giao commit hợp đồng đầu. |
| 29/11 · 08:00–12:00 | Tạo guest workspace, luồng tạo lệnh, endpoint đánh giá và D1 | Bộ thu dữ liệu nhận từ C, kiểm tra 4 đặc trưng trên hai thiết bị, tập mẫu kỹ thuật tách riêng | Giao form người nhận → xem lại → xác nhận dùng được trên điện thoại, kiểm tra ghi đặc trưng trước quyết định | Mời 16 người, bắt đầu 8 người tác vụ thường. Trước 12:00 phải thu được ít nhất một phiên thật có đồng ý từ URL công khai. |
| 29/11 · 13:00–18:00 | Lưu ca, giữ/hủy/ghi sổ nguyên tử, API dùng được với payload mới | Fit bản tham chiếu đầu, kiểm thử dữ liệu thiếu, xuất model v0 và ví dụ đối chiếu | Giao màn hình lý do, hành động dừng, danh sách và chi tiết ca | Hai thành viên đổi máy, tự tạo ca rồi thấy cùng mã trong bàn vận hành. Nếu trễ, cắt đồ thị và tinh chỉnh giao diện. |
| 29/11 · 19:00–22:00 | Ghép ba phần, cung cấp URL và một yêu cầu API dùng được từ ngoài | Kiểm tra parity ngoại tuyến/Worker, gắn phiên bản, ghi số người thực tế | Chạy bốn ca nghiệm thu trên mobile và desktop, ghi lỗi theo mức ảnh hưởng | **Mốc 1:** trên 4G mở link, tạo dữ liệu mới, thấy quyết định và ca sau tải lại. Bản mẫu dựng sẵn không đủ qua mốc. |
| 30/11 · 08:00–12:00 | Cách ly phiên, giới hạn đầu vào/token, xóa dữ liệu và hoàn thiện so sánh trên bản sao | Dùng 4 người hiệu chỉnh, chốt ngưỡng, bản đối chứng, file model và hash | Hoàn thiện thao tác đánh dấu ca, chế độ bàn phím và từ chối thu thập | Giữ riêng nhãn và biến thể tác vụ của 4 người thử mù. Chốt tiêu chí đánh giá trước khi cho B xem kết quả. |
| 30/11 · 13:00–20:00 | Chạy lỗi mạng, xác nhận lặp, hai cửa sổ độc lập và kiểm tra quota | Chạy so sánh mù cùng trưởng nhóm, lập bảng từng ca, đo độ trễ | Thử khả năng hiểu cảnh báo, đo thời gian chuyên viên, sửa câu gây hiểu nhầm | **Mốc 2:** 20:00 chọn chính sách can thiệp hoặc chế độ quan sát. Chốt phạm vi tính năng, lưu ca thành công lẫn ca sai. |
| 01/12 · 08:00–15:00 | Khôi phục từ checkout sạch, chốt README và phiên bản triển khai | Chốt model card, bảng số liệu có mẫu số và giấy phép của dữ liệu/model | Kiểm thử thiết bị, chụp màn hình thật, làm bản nháp hướng dẫn 1 trang và slide | Duyệt từng tuyên bố, quyền sử dụng tài sản, dữ liệu người thử và bố cục câu chuyện. |
| 01/12 · 15:00–21:00 | Đóng bản ứng viên, rollback trước khóa nếu cần, ghi tag/hash, giữ nguyên URL | Trực kiểm tra đối chiếu khi ghi hình | Quay video thao tác thật, xuất MP4 và PDF, mở lại trên máy khác | **Mốc 3:** khóa tính năng và số liệu lúc 20:00. Đến 21:00 phải có đủ bốn tệp nháp từ cùng bản chạy. |
| 02/12 · 08:00–12:00 | Giải nén ZIP ở thư mục sạch, chạy đúng README, test API không dùng máy đội | Kiểm tra câu chữ về AI trong cả slide và video | Kiểm link/QR trên điện thoại 4G, PDF đúng số trang, MP4 đọc được | Hai người thay nhau làm giám khảo lần đầu. Chỉ sửa lỗi chặn dùng/nộp và xuất lại tài liệu chịu ảnh hưởng. |
| 02/12 · 13:00–18:00 | Đối chiếu bản online với tag, theo dõi hạn mức và thời hạn host đến 11/12 | Lưu bằng chứng kiểm tra, phiên bản và số liệu cùng bản phát hành | Rà âm thanh, phụ đề, đường dẫn và định dạng cuối | **16:00** trưởng nhóm tải đủ bốn tệp. **18:00** kiểm tra ghi nhận trên nền tảng, lưu biên nhận và bản đúng đã nộp. |

**Đường găng** là hợp đồng → form thu phiên trực tuyến → dữ liệu có đồng ý → đóng model → bộ kiểm tra mù → số liệu cuối → slide/video. Nếu mất nửa ngày, bỏ hoạt ảnh, đồ thị, PWA cài đặt và mọi native SDK. Giữ API cho đầu vào tự do, chuyển tiền thử có giữ lệnh, bàn ca có so sánh, phiên bản mô hình và bốn tệp. Nếu hosting mặc định bị chặn trong hai giờ đầu, A dùng tài khoản hosting đội đã có cho cùng web/API và kho lưu trữ bền, cập nhật địa chỉ trước khi in QR. Không dùng tunnel từ máy cá nhân làm URL nộp.

**Quy mô thí điểm để trình bày với BGK.** Đề xuất một đối tác fintech, một luồng chuyển tiền cho người nhận mới và hai tuần chạy song song với chính sách sẵn có. Tuần đầu, chuyên viên đối chiếu các ca mà hai chính sách bất đồng và gán nhãn sau xác minh. Tuần thứ hai, đo số ca đáng xem trong 10 ca ưu tiên đầu, số lần hỏi thêm trên 1.000 lệnh chính đáng và số phút chuyên viên dành cho mỗi ca đúng. Chủ sản phẩm phía đối tác quyết định có thử can thiệp hay tiếp tục thu dữ liệu. Tính số giờ vận hành có thể tiết kiệm từ số ca thực và chênh lệch thời gian thực đo. Đây là đề xuất triển khai tiếp theo, chưa có cam kết từ đối tác.

## 7. Bài nộp và câu chuyện ba phút

| Thành phần | Người chịu trách nhiệm | Nội dung và cách kiểm |
|---|---|---|
| PDF hướng dẫn ≤ 1 trang A4 | C soạn, A kiểm URL | URL bấm được và QR cùng đích, 3 bước tạo phiên → dừng/xác nhận → xem lại ca. Ghi rõ dùng số dư thử. Có ví dụ gọi API. Luồng khách cấp quyền riêng ngay khi mở. Nếu cuối cùng cần login, thêm tài khoản và mật khẩu dùng thử còn hạn. Mở PDF từ thiết bị ngoài đội. |
| ZIP toàn bộ mã nguồn | A đóng, B đối chiếu model, dữ liệu | Gồm source web/API/model, hợp đồng, migration, script huấn luyện, artifact dùng để suy luận, test, lockfile, README. README có cách chạy sạch, biến môi trường mẫu, công nghệ, tài sản có sẵn và giấy phép, nguồn/phạm vi/quyền sử dụng dữ liệu, thư viện OSS và công cụ AI đã dùng. Giải nén và chạy thử, loại khóa, credential, dữ liệu thô và node_modules. |
| Slide PDF tối đa 10 trang | C dàn trang, trưởng nhóm duyệt | Dùng 9 trang theo dàn ý bên dưới, ảnh của bản đã khóa, các tuyên bố có số đo hoặc nguồn. Đây cũng là bộ slide chung kết. So đúng số trang và thử chiếu ở kích thước phòng họp. |
| Video MP4 tối đa 3 phút | C quay, trưởng nhóm thuyết minh | Mục tiêu 2:45–2:50. Quay cùng URL công khai, hiện mã ca nhất quán ở hai màn hình, phóng đủ đọc. Kiểm duration trên file xuất cuối và xem lại có âm thanh trên một máy khác. |

**Chín trang slide.** 1 — Một người dùng chính chủ vẫn có thể bị dẫn dụ khi chuyển tiền cho người mới. 2 — Ca Việt Nam và khâu chuyên viên cần quyết định. 3 — Điều MoMo đã làm và phần đội muốn kiểm chứng. 4 — Một phiên điện thoại thực tế trước khi xác nhận. 5 — AI so sánh phiên như thế nào, dữ liệu tối thiểu và giới hạn. 6 — Cùng mã ca ở bàn vận hành, so sánh hai chính sách. 7 — Bảng kết quả thực đo, ca cảnh báo nhầm và quyết định sau kiểm thử. 8 — Endpoint, phạm vi thực thi và điều kiện thí điểm với ví đối tác. 9 — Link dùng ngay, giới hạn đã biết và mục tiêu thí điểm tiếp theo.

**Video.** 00:00–00:15 mở bằng tình huống. 00:15–00:55 quay người dùng tạo người nhận thử và thao tác thật. 00:55–01:20 quay lý do, lựa chọn dừng và số dư. 01:20–01:55 chuyển sang ca vừa sinh, xem căn cứ và thử lại hai chính sách. 01:55–02:20 cho thấy ca học phí chính đáng hoặc một cảnh báo nhầm, chuyên viên ghi nhận. 02:20–02:40 cho thấy một đầu vào API mới và phép đo trên tập mù. 02:40–02:50 để URL và hướng dẫn bắt đầu. Nếu chọn chế độ quan sát, hiện rõ quyết định thực và kết quả mô hình đề xuất.

**Câu hỏi chung kết cần trả lời được bằng sản phẩm.** “Tắt AI thì kết quả nào đổi?” → mở so sánh trên cùng ca. “Một người lớn tuổi thao tác chậm thì sao?” → mở ca hợp lệ có gián đoạn và đường tiếp tục. “Đây có thực sự chặn chuyển tiền?” → chỉ ra trạng thái lệnh và sổ cái thử, sau đó nêu chỗ tích hợp ở ví đối tác. “Tiết kiệm được bao nhiêu công sức?” → đưa thời gian xử lý ghép cặp, số người thử và sai sót. “Tích hợp vào nơi khác cần gì?” → đưa ví dụ API đã chạy từ một client độc lập và cách thu bộ tham chiếu mới.

**Sau khi nộp.** Trưởng nhóm giữ biên nhận, tag và checksum bốn tệp. Duy trì URL, quota, DNS và quyền truy cập qua hết 11/12. Cấu hình tránh tự triển khai từ nhánh đang phát triển. Sau hạn chính thức, tuân thủ việc cố định bài và sản phẩm theo thể lệ. Nếu được chọn ngày 08/12, đội dùng chính slide đã nộp để luyện hỏi đáp cho 11/12. [FAQ của BTC](https://techday.momo.vn/index.html)
