# Đánh giá giai đoạn 1

## Trạng thái và nguồn dữ liệu

Bản sửa ngày 28/11/2026 theo hợp đồng v1 đã khóa. Số người tham gia thực tế: **0**. Số phiên thực tế: **0**. Chưa có tập train, hiệu chỉnh hoặc test từ người tham gia; chưa có nhãn mù được mở.

Bộ tham chiếu gồm 12 dòng kỹ thuật viết tay trong `risk/model.js`, nguồn `illustrative-synthetic-v1`. Các dòng minh họa cả thao tác bàn phím và phiên bị gián đoạn; không xác lập hành vi bình thường của dân số. Các input biến đổi trong test cũng là dữ liệu tự tạo, không phải người thử hay bằng chứng phát hiện gian lận.

- Model: `illustrative-synthetic-v1:knn-iqr-v1`.
- Policy: `illustrative-policy-v2:baseline` và `illustrative-policy-v2:combined`.
- Chưa chạy bộ test của bản sửa này trong lượt bàn giao; chưa có log thực thi, checksum hoặc commit để báo cáo.
- Không tuyên bố đã kiểm tra thực thi trên trình duyệt/Worker hoặc đối chiếu hai bản cài.

## Đặc trưng và thiếu dữ liệu

| Trường | Đại lượng quan sát |
| --- | --- |
| `reviewVisibleMs` | Tổng thời gian màn hình xác nhận hiển thị khi ứng dụng đang hiện, tính bằng ms |
| `editReturns` | Số lần quay lại sửa thông tin từ màn hình xác nhận |
| `hiddenCount` | Số lần ứng dụng chuyển sang trạng thái bị ẩn trong giai đoạn xác nhận |
| `hiddenMs` | Tổng thời gian ứng dụng bị ẩn trong giai đoạn xác nhận, tính bằng ms |

Bốn giá trị dùng để chấm phải là số nguyên an toàn không âm. Số 0 hợp lệ, không thay cho dữ liệu thiếu. `features:null`, trường null, trường thiếu hoặc giá trị không hợp lệ khiến scorer dùng baseline, trả `coverage:insufficient` và `score:null`. API vẫn phải kiểm tra request theo hợp đồng: object thiếu trường, trường ngoài khai báo hoặc giá trị sai kiểu bị từ chối; scorer không thay thế lớp kiểm tra đó.

Baseline không đọc features và luôn có `coverage:insufficient`. Combined có `coverage:sufficient` khi dùng đủ bốn đặc trưng hợp lệ. Coverage chỉ nói dữ liệu được dùng, không nói độ tin cậy hay mức an toàn.

## Khoảng cách, điểm và chính sách

Artifact được fit xác định từ các dòng tự tạo: làm thô thời gian theo 1.000 ms, đếm theo 1; chuẩn hóa bằng IQR có sàn theo đơn vị làm thô; lấy trung bình khoảng cách Euclid tới 3 láng giềng gần nhất. Ngưỡng thô là phân vị 95% của khoảng cách leave-one-out nhân 1,25, với sàn 0,5. Đây là hiệu chỉnh minh họa trên bộ tham chiếu, không phải hiệu chỉnh bằng người thật hoặc kiểm định độc lập.

Gọi khoảng cách thô là `d`, ngưỡng artifact là `t`. Điểm công khai là `d / (1 + d)`, hữu hạn trong `[0,1]`, không phải xác suất gian lận. Quyết định so sánh **d > t**, không so điểm đã biến đổi với ngưỡng thô; bằng ngưỡng không kích hoạt nhánh hành vi.

| Chính sách | Điều kiện `verify` |
| --- | --- |
| Baseline | Người nhận mới VÀ dải tiền cao |
| Combined, đủ hành vi | (Người nhận mới VÀ dải tiền cao) HOẶC (người nhận mới VÀ dải tiền trung bình VÀ d > t) |
| Combined, thiếu hành vi | Giống baseline |

Chỉ hai tên policy `baseline` và `combined` được scorer chấp nhận. Phương án chỉ hành vi, nếu phân tích sau này, phải nằm ngoài giao diện scorer đã khóa và không được xem là chính sách công khai thứ ba.

Lý do hiển thị bằng tiếng Việt, nêu đúng ngữ cảnh, vị trí so với ngưỡng minh họa và các đại lượng đã quan sát. Không dùng đóng góp bình phương khoảng cách làm lời giải thích cho người dùng; không suy ra bị thúc giục, ý định hay gian lận từ số lần sửa hoặc ẩn ứng dụng.

## Ví dụ cùng ngữ cảnh và phản ví dụ

Các kết quả dưới đây là kỳ vọng có assertion trong bộ test, chưa phải kết quả chạy được ghi nhận cho bản sửa này.

Giữ nguyên context `{newPayee:true, amountBand:'medium'}`:

| Input tự tạo | Baseline | Combined | Coverage combined |
| --- | --- | --- | --- |
| `{reviewVisibleMs:30000, editReturns:1, hiddenCount:0, hiddenMs:0}` | continue | continue | sufficient |
| `{reviewVisibleMs:30000, editReturns:100, hiddenCount:0, hiddenMs:0}` | continue | verify | sufficient |
| `null` | continue | continue | insufficient |

Hai dòng đầu là phản ví dụ cùng ngữ cảnh đối với nhận định rằng combined luôn giống baseline: thay hành vi có thể đổi hành động ở dải trung bình/người nhận mới. Đây chỉ chứng minh nhánh mã có tác dụng, không chứng minh phát hiện thêm tình huống nguy hiểm.

Phản ví dụ về giới hạn suy luận: một người chuyển học phí chính đáng có thể sửa nhiều lần hoặc ẩn ứng dụng để tra hóa đơn. Cùng context và cùng bộ đếm với một phiên bị thúc giục sẽ cho cùng kết quả; phần mềm không đủ căn cứ phân biệt hai ý định. Input thiếu hành vi cũng không đủ căn cứ suy luận bất thường. Với người nhận không mới hoặc dải tiền thấp, khoảng cách lớn vẫn không đủ điều kiện verify theo chính sách kết hợp. Với người nhận mới/dải cao, hành vi trong ngưỡng vẫn verify theo ngữ cảnh.

## Kiểm tra kỹ thuật có thể chạy lại

Coordinator chạy `node risk/test.mjs` sau khi ghi các file. Test đối chiếu artifact với `fitReference(referenceRows, 'illustrative-synthetic-v1')`; không sửa model hoặc fit-core.

Phạm vi assertion: ma trận sáu context với hành vi tham chiếu, hành vi khác biệt và toàn số 0; fallback cho từng trường thiếu/null/sai kiểu/không nguyên/ngoài miền số nguyên an toàn; baseline không đọc features; policy ngoài hợp đồng bị từ chối; điểm biến đổi đối chiếu khoảng cách tính độc lập; giá trị nguyên an toàn cực đại; tính xác định và không sửa đầu vào; lý do phản ánh số liệu thực tế. Test cũng kiểm tra ID và dữ kiện xuất hiện sau quyết định không ảnh hưởng scorer; API phải từ chối các trường ngoài schema đó.

Sau khi chạy, lưu lệnh, mã thoát, stdout, commit và checksum artifact cùng báo cáo. Kết quả pass chỉ là kiểm tra kỹ thuật với fixture tự tạo, không phải đánh giá hiệu quả trên con người.

## Kế hoạch đánh giá người thật — chưa thực hiện

Trước tuyển người, chốt đồng ý tham gia, quyền dừng hoặc từ chối ghi thao tác, thời hạn lưu/xóa dữ liệu và người được truy cập. Chỉ dùng tiền thử. Không xem việc từ chối ghi thao tác là nhãn rủi ro.

Tạo cặp tác vụ bình thường và bị thúc giục có cùng người nhận mới/dải tiền trung bình; để người thử tự thao tác, không chỉ dẫn họ tạo bộ đếm mong muốn. Bổ sung chuyển học phí chính đáng, dùng bàn phím và tra hóa đơn. Tách theo người giữa tập tham chiếu, hiệu chỉnh và test; dành riêng biến thể kịch bản cho tập mù. Không đưa ID, nhãn kịch bản, câu trả lời sau quyết định hoặc kết quả nghiệp vụ vào bốn đặc trưng.

Khóa artifact, ngưỡng, policy, mã đo và cách tính chỉ số trước khi trưởng nhóm mở nhãn mù. So baseline và combined trên cùng snapshot trước câu hỏi xác minh. Phân biệt nhãn tình huống bị thúc giục với gian lận thực tế; không dùng câu trả lời sau can thiệp để giải thích ngược quyết định ban đầu.

| Chỉ số cần báo cáo | Hiện trạng |
| --- | --- |
| Số người / phiên thực | 0 / 0 |
| Ca tình huống phát hiện thêm so baseline | Chưa đo; mẫu số thực 0 |
| Ca hợp lệ bị hỏi thêm | Chưa đo; mẫu số thực 0 |
| Phiên thực thiếu dữ liệu | Chưa đo; chưa có phiên thực |
| Ca thất bại trên người thật | Chưa đo |
| Tỷ lệ phát hiện, hỏi thêm và khoảng bất định | Không tính khi mẫu số bằng 0 |

Chưa có lịch thu thập dữ liệu được xác nhận. Cần có dữ liệu và log đánh giá trước khi đưa bất kỳ chỉ số hiệu quả nào lên slide. Hiện chỉ bàn giao scorer, test và quy trình; chưa có bằng chứng để khuyến nghị triển khai can thiệp thực tế.
