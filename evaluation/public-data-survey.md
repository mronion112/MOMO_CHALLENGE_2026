# Dữ liệu công khai cho TechIn Bank

Phép thử cần kiểm chứng là liệu tín hiệu có **trước khi chuyển tiền** có giúp phân biệt người thực hiện giao dịch hợp lệ, kể cả người rời ví tra hóa đơn, với chính chủ đang bị kẻ lừa đảo hướng dẫn. Một nguồn có giá trị trực tiếp cần có đơn vị phiên, nhãn độc lập, tín hiệu tương ứng với ví và cách tách người giữa train và test. Khảo sát ngày 29/11/2026 cho thấy các nguồn sau đáp ứng những phần khác nhau.

| Nguồn gốc | Dữ liệu và nhãn | Giá trị đối với TechIn Bank |
|---|---|---|
| [Kaya, Lund University](https://lup.lub.lu.se/student-papers/record/9233794) | Luận văn dùng phiên thanh toán ngân hàng và nhãn lừa đảo bằng thao túng xã hội. | Gần nhất về câu hỏi nghiên cứu. Tôi tìm thấy công bố nghiên cứu nhưng chưa xác minh được bản dữ liệu từng phiên cho tải về. |
| [DAKOTA, bài báo của tác giả](https://ris.utwente.nl/ws/portalfiles/portal/460192986/DAKOTA_Sensor_and_Touch_Screen-Based_Continuous_Authentication_on_a_Mobile_Banking_Application.pdf) | 45 người làm tác vụ ngân hàng trên Android. Có chuyển tiền, dữ liệu chạm và chuyển động. Tác giả chia sẻ dữ liệu qua email. | Hợp với nghiên cứu thao tác trong app ngân hàng. Mục tiêu gốc là nhận biết danh tính. Việc trợ lý đọc hướng dẫn trong thí nghiệm không tạo nhãn lừa đảo. |
| [KeystrokeMouse-TZ, bài công bố](https://www.ieice.org/publications/proceedings/summary.php?expandable=0&iconf=APCC&number=F4-3-1&session_num=F4-3&year=2025) | Người thật sử dụng mô phỏng ngân hàng web, có phím và chuột. Nghiên cứu tạo tình huống kẻ giả mạo bằng nhiễu tổng hợp. | Phù hợp đánh giá thao tác trên web và bài toán xác thực. Nhãn tấn công tổng hợp không xác nhận chủ tài khoản bị dụ chuyển tiền. |
| [MobileStress, Texas A&M](https://psi.engr.tamu.edu/mobilestress/) | 20 người gõ trong hai điều kiện. Điều kiện stress có bài tính nhẩm xen ngang. Nhóm tác giả yêu cầu liên hệ để được cấp quyền. | Rất phù hợp kiểm tra ảnh hưởng của gián đoạn; bản thân sự xuất hiện bài tính có thể giải thích các khoảng dừng. |
| [Sağbaş và cộng sự, dữ liệu gốc](https://github.com/arifsagbas/stress_detection_dataset) | Hai đợt thu, mã 1–46 và 47–110. Nhãn CALM/STRESS theo điều kiện gõ trên smartphone. Bộ đếm phím lặp theo nhịp lấy mẫu cho phép trích khoảng thời gian gần đúng. | **Nguồn dùng trong benchmark.** Có thể tách toàn bộ người đợt sau để test, và loại nội dung gõ, cảm biến, ID khỏi đầu vào. Kho công khai chưa ghi giấy phép dữ liệu riêng ở commit đã dùng. Báo cáo chỉ cung cấp mã phân tích, tham số fit và thống kê gộp; không đưa bản ghi gốc vào gói sản phẩm. |
| [H-MOG](https://hmog-dataset.github.io/hmog/) và [Typing37k, Aalto](https://cbl.aalto.fi/data/) | H-MOG thu thao tác đọc, gõ và bản đồ của 100 người; có điều kiện sử dụng nghiên cứu phi thương mại. Typing37k thu dữ liệu gõ văn bản trong trình duyệt di động. | Hữu ích khi nghiên cứu biến thiên thao tác tự nhiên. Thiếu nhãn xác nhận bị dẫn dụ chuyển tiền. |
| [FCA Digital Sandbox](https://www.fca.org.uk/firms/digital-sandbox/authorised-push-payment-synthetic-data) | Có nhãn APP scam, giao dịch và metadata viễn thông; cá nhân và sự kiện được mô phỏng. | Hợp kiểm thử tích hợp ngữ cảnh thanh toán. Không cung cấp phép đo thao tác của người thật cho câu hỏi này. |

Trong bộ được chọn, người tham gia làm CALM trước, sau đó trải qua tác nhân gây áp lực rồi thực hiện bài gõ STRESS. Nhịp khác nhau có thể phản ánh thứ tự, việc đã quen câu, tốc độ được yêu cầu và đồng hồ đếm ngược. Tách người giúp kiểm tra khả năng tổng quát sang người mới; những yếu tố trong cùng giao thức vẫn còn. [Quy trình gốc và tần số 20 Hz](https://acikerisim.mu.edu.tr/xmlui/bitstream/handle/20.500.12809/583/Ball%C4%B1.pdf?sequence=1)

## Kiểm tra nguồn cho bài toán chuyển tiền và tra hóa đơn

Để chấm mô hình chính, mỗi phiên cần liên kết được thao tác trước xác nhận với nhãn APP scam (chính chủ bị dụ chuyển tiền) hoặc giao dịch hợp lệ, cùng mã người ẩn danh hoặc cách tách người mà đơn vị cung cấp đã kiểm tra. Chỉ phép đo riêng về **cảnh báo nhầm khi tra hóa đơn** mới cần thêm căn cứ độc lập rằng người dùng đang tra hóa đơn hợp lệ. Một lần trang bị ẩn có nhiều nguyên nhân; một hóa đơn xuất hiện trong kịch bản cũng chưa chứng minh người dùng đã mở nó.

| Đầu mối đã đối chiếu | Bằng chứng và tình trạng truy cập |
|---|---|
| Akesson, Gathergood và Quispe-Torreblanca, hợp tác với Open Banking Implementation Entity | Thí nghiệm online trên khoảng 10.000 người trưởng thành ở Anh, có hóa đơn sửa bếp hợp lệ và giả mạo, mua laptop và giả danh cơ quan thuế. Tác giả ghi nhận hoàn tất/hủy và thời gian làm kịch bản (bảng C11). Đây là đầu mối ưu tiên để hỏi về thao tác đối chiếu hóa đơn. Chưa tìm được gói dữ liệu cấp người/phiên tải công khai hay xác nhận có sự kiện mở/đóng hóa đơn gắn thời điểm. Thời gian đến khi hoàn tất/hủy có thể bao gồm cả phần sau cảnh báo. [Nghiên cứu gốc, mục 2.1 và bảng C11](https://www.nottingham.ac.uk/cedex/documents/papers/cedex-discussion-paper-2023-08.pdf) |
| Trustly/Lund | Khoảng 70.000 phiên checkout Thụy Điển trong ba tháng, có nhãn lừa đảo bằng thao túng xã hội và tín hiệu thời gian tại các bước xác thực. Bản công bố xác nhận dữ liệu đã được nghiên cứu; chưa xác nhận quyền cấp lại, mã tách theo người hoặc nhãn tra hóa đơn. Đây là đầu mối ưu tiên cho kết quả trên giao dịch thực. [Hồ sơ nghiên cứu](https://lup.lub.lu.se/student-papers/record/9233794) |
| VTB/Data Fusion 2026, Guardian | BTC mô tả lịch sử của 100.000 khách hàng. Nhãn đích là giao dịch khách hàng không xác nhận; tập test do BTC giữ nhãn. Giao dịch khả nghi được khách hàng xác nhận là loại riêng. Không thể đổi các nhãn này thành nhãn chính chủ bị dụ chuyển tiền. Trang dữ liệu giới hạn cho người tham gia. [Định nghĩa nhãn](https://ods.ai/competitions/data-fusion2026-guardian) · [Điều kiện truy cập](https://ods.ai/competitions/data-fusion2026-guardian/dataset) |
| Fatah và Rashid, Zenodo v7 | Đã đọc header CSV và README của bản v7. Mỗi dòng có mã giao dịch, số tiền, các biến V1–V28, nhãn và đầu ra mô hình. README định nghĩa response_time_ms là độ trễ API. Tệp không có cột sự kiện màn hình, tra hóa đơn hoặc mã người dùng ổn định đã xác nhận. [Tệp và README](https://zenodo.org/records/21511985) |

Đối chiếu thêm kết quả từ DataCite và Harvard Dataverse bằng tên hai nghiên cứu và các cụm “authorised push payment”, “authorized push payment”, “payment scam”. Với hai bản ghi trông gần bài toán nhất, API Zenodo chỉ liệt kê một tệp PDF cho bài *Development of a mobile anti-fraud model based on session and transaction analysis*; kho CAVER-G ghi rõ dùng bộ Aizle/Bigspark tổng hợp. Các truy vấn này kiểm tra kết quả được lập chỉ mục và không loại trừ dữ liệu được lưu dưới tên khác hoặc chỉ chia sẻ nội bộ. [Manifest Zenodo](https://zenodo.org/api/records/24050234) · [Mô tả nguồn của CAVER-G](https://api.figshare.com/v2/articles/34776057/versions/2)

Nếu xin dữ liệu, nên xin **data dictionary và vài dòng mẫu ẩn danh trước**. Cần hỏi: có mã người/phiên không; model sẽ quyết định ở mốc nào; sự kiện thao tác và hiển thị cảnh báo nằm trước hay sau mốc đó; nhãn lấy từ hồ sơ điều tra hay kịch bản; có xác định được người thực sự mở hóa đơn hợp lệ không; và phạm vi sử dụng nào được phép cho cuộc thi. Có thể xin các bộ đếm theo bước thay cho nội dung nhập hoặc ảnh hóa đơn. Chưa có xác nhận các bên sẽ cấp quyền.

## Kết quả trên 64 người ở đợt thu thứ hai

Trong 1.353 tệp nguồn, 1.343 tệp đủ điều kiện. Tập train có 352 mẫu từ 36 người (173 CALM, 179 STRESS), tập hiệu chỉnh có 99 mẫu từ 10 người (49, 50), tập test có 892 mẫu từ 64 người (445, 447). Loại 9 tệp có dưới 10 lần tăng bộ đếm phím và 1 tệp đổi mã bài trong đoạn quan sát. Mỗi tệp đóng góp tối đa một mẫu. Dùng 10 lần tăng đầu tiên, tương ứng với 9 khoảng thời gian giữa chúng. Với 444 cặp bài có dữ liệu ở cả hai điều kiện trên tập test, hồi quy logistic xếp điểm STRESS cao hơn CALM trong tương đương 50,1% số cặp (hòa tính nửa điểm).

| Mô hình đã fit | AUROC test (khoảng 95%, bootstrap theo người) | Phát hiện STRESS / 447 | Báo nhầm CALM / 445 |
|---|---|---|---|
| Logistic từ trung vị, khoảng dài nhất và số khoảng nghỉ | 0,492 (0,459–0,525) | 362 (81,0%) | 354 (79,6%) |
| Logistic chỉ dùng số khoảng nghỉ 5–60 giây | 0,500 (0,491–0,510) | 0 | 0 |
| k-NN học trên CALM, k = 3 | 0,494 (0,462–0,526) | 226 (50,6%) | 228 (51,2%) |
| Mốc luôn trả CALM | 0,500 | 0 | 0 |

Ngưỡng được khóa trên tập hiệu chỉnh. Với mô hình đầu tiên, 4/49 lượt CALM bị đánh dấu ở bước hiệu chỉnh nhưng 354/445 lượt CALM bị đánh dấu ở test. Trong 9 khoảng đầu được quan sát, chỉ 9/445 mẫu CALM và 9/447 mẫu STRESS ở test có ít nhất một khoảng nghỉ 5–60 giây. Bộ test thể hiện cả việc mất khả năng xếp hạng và việc ngưỡng không giữ được tỷ lệ báo nhầm khi chuyển đợt thu. Chưa tách được nguyên nhân của thay đổi phân bố. Các khoảng tin cậy biểu thị biến thiên khi lấy lại mẫu người trong đợt test.

**Hàm ý cho ví.** Chưa có cơ sở để dùng nhịp gõ hoặc số lần nghỉ đơn lẻ làm lý do giữ tiền. Benchmark chỉ xem một đoạn đầu khi chép văn bản; nó chưa chấm mô hình bốn trường của ví, chưa đo chính sách hỏi xác minh khi chuyển tiền và chưa đo tỷ lệ hỏi nhầm người đi tra hóa đơn. Nhãn do tác giả gắn theo điều kiện thí nghiệm, mang cả ảnh hưởng của thứ tự và giới hạn thời gian. Bài báo của tác giả dùng nhiều đặc trưng cảm biến hơn, nên các con số họ công bố thuộc phép thử khác. [Bài báo đợt mở rộng](https://link.springer.com/article/10.1007/s11042-023-15706-1) · [Kết quả máy đọc được](public-pressure-results.json)

## Chạy lại

Từ thư mục dự án, tạo môi trường Python 3.13 riêng và dùng 7-Zip với hỗ trợ RAR. Tham số đầu vào là thư mục chứa sáu archive nguyên gốc. Chương trình kiểm SHA-256 trước khi giải nén và xóa bản giải nén tạm khi xử lý xong. Mỗi lần chạy fit lại từ đầu theo [giao thức đã khóa](public-pressure-protocol.md).

```sh
git clone https://github.com/arifsagbas/stress_detection_dataset.git ../sagbas-public
git -C ../sagbas-public checkout f53fe924cbeae8c6e94584a499c8af1b4b93e07b
python -m pip install numpy==2.2.6 scipy==1.15.3 scikit-learn==1.6.1
python evaluation/public_pressure.py ../sagbas-public --output evaluation/public-pressure-results.json
```

Trường `fit` trong JSON lưu hệ số, hệ số chặn và phép chuẩn hóa của hai mô hình logistic. Với k-NN, chạy lại script để dựng bộ tham chiếu từ đúng tập CALM. Đây là công cụ nghiên cứu chạy offline; không có dữ liệu người dùng thử ví nào được gửi vào quá trình này.
