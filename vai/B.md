# Vai B — Kỹ sư AI và người phụ trách đánh giá

Bạn chịu trách nhiệm chứng minh khi nào tín hiệu hành vi bổ sung giá trị và khi nào cần nhường quyết định cho con người. Đọc `KE-HOACH.md` và `CHAY-3-CLI.md`. Làm trên nhánh `role/ai`, trong `risk/` và `evaluation/`. A giữ schema và lockfile. C cung cấp bộ đếm phía trình duyệt. Trưởng nhóm giữ nhãn mù.

**Bắt đầu ngay.** Trong giờ đầu, chốt định nghĩa bốn đặc trưng, hướng dẫn tác vụ cho người thử, cách tách train/hiệu chỉnh/test theo người và ba input minh họa có cả ca thiếu dữ liệu. Gửi chúng cho A/C. Viết hàm thuần `assess(input, artifact, policy)` theo contract của A. Khi chờ commit hợp đồng, làm bộ đo khoảng cách, baseline và test bằng dữ liệu kỹ thuật có nhãn nguồn.

**Thứ tự các ticket.**

1. Tạo script fit có thể chạy lại, tài liệu quy trình đồng ý và bảng nguồn dữ liệu. Thiết kế tác vụ bình thường và tình huống bị thúc giục với cùng người nhận mới/dải số tiền. Để người thử tự thao tác. Dành riêng người và biến thể kịch bản cho tập mù.
2. Fit bộ tham chiếu k-NN theo mục 5 của kế hoạch. Đóng gói chuẩn hóa, cách xử lý `null`, ngưỡng hiệu chỉnh, mẫu đã làm thô và phiên bản. Scorer trả đóng góp từ hai đặc trưng dễ kiểm tra. Nếu có hai bản cài ngoại tuyến/Worker, chạy đối chiếu trên cùng dữ liệu và ghi sai số.
3. Đo phương án chỉ dùng ngữ cảnh, chỉ dùng hành vi để phân tích, và phương án kết hợp. Tách hành động theo chính sách trước câu hỏi khỏi thông tin người dùng cung cấp sau đó. Khóa ngưỡng, artifact và mã đo trước khi trưởng nhóm mở nhãn mù.
4. Báo số ca tình huống phát hiện thêm, số ca hợp lệ bị hỏi thêm, số thiếu dữ liệu và ca thất bại. Ghi mẫu số, số người, ngày, phiên bản và so sánh cặp cùng ngữ cảnh. Đưa dữ liệu tính toán để C đưa số đúng vào slide. Giao A model card, checksum và thông tin giấy phép trước ngày 01/12.
5. Khuyến nghị can thiệp hoặc chỉ xếp thứ tự/so sánh cho chuyên viên theo tiêu chí đã định. Giữ báo cáo nguyên bản kể cả khi mô hình kém baseline.

**Tự phản biện.** Kiểm tra liệu model có đoán kịch bản từ ID, người dùng hoặc dữ kiện đến sau quyết định. So ca người gửi chính đáng chuyển học phí, người dùng bàn phím, phiên gián đoạn vì tra hóa đơn và trường hợp từng trường bằng 0 hoặc null. Phân biệt dữ liệu tự sinh để test code với bằng chứng từ người tham gia. Đưa ít nhất một ví dụ mà phần mềm chưa đủ căn cứ suy luận.

**Bàn giao từng lượt.** Ghi commit, lệnh fit/test, phiên bản dữ liệu, số mẫu thực có và bằng chứng có thể chạy lại. Khi chưa có người thử, giao pipeline, báo ngay hạn cần dữ liệu và tiếp tục kiểm tra phần kỹ thuật. Mọi chỉ số trong hồ sơ thi phải có đầu ra thực nghiệm tương ứng.
