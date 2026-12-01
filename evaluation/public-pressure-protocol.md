# Giao thức đánh giá trên dữ liệu công khai

**Câu hỏi.** Chỉ nhìn nhịp thay đổi bộ đếm phím, mô hình có phân biệt được hai điều kiện gõ CALM và STRESS của Sağbaş, Korukoglu và Ballı trên những người mới không? Mục tiêu phụ là đo xem số khoảng ngừng 5–60 giây mà TechIn Bank quan tâm có đủ tín hiệu trong đoạn nhập ngắn hay không.

**Nguồn.** Lấy đủ sáu archive từ commit `f53fe924cbeae8c6e94584a499c8af1b4b93e07b`. Đợt gốc là ID 1–46, đợt mở rộng là 47–110 theo tác giả. Mỗi tệp là một người, một điều kiện, một bài gõ. [Kho gốc](https://github.com/arifsagbas/stress_detection_dataset/tree/f53fe924cbeae8c6e94584a499c8af1b4b93e07b)

**Cách chia cố định trước khi chấm.** ID 1–36 để fit, 37–46 để chọn ngưỡng, 47–110 để test một lần theo thiết kế đã chốt. Mỗi tệp đóng góp tối đa một mẫu. Không tạo cửa sổ chồng lấn. Đếm cả tệp bị loại ở mỗi nhóm và mỗi điều kiện.

**Đầu vào.** Chỉ dùng cột 4 (bộ đếm lần nhấn) và thứ tự lấy mẫu ở tần số danh định 20 Hz. Lấy 10 lần đầu bộ đếm tăng so với mẫu trước, thành 9 khoảng. Bỏ tệp không đủ 10 lần tăng. Nếu nhiều phím cùng rơi vào một lần lấy mẫu thì chỉ quan sát được một lần tăng. Ba đặc trưng là trung vị khoảng cách thời gian, khoảng cách dài nhất và số khoảng từ 5 đến 60 giây. Không dùng tổng thời lượng tệp vì giới hạn thời gian là một phần của thiết kế thí nghiệm. Không dùng ID, nội dung gõ, độ dài câu, cảm biến, nhân khẩu học hay thứ tự điều kiện làm đặc trưng.

**Mô hình.** Chính: hồi quy logistic chuẩn hóa, C=1, trọng số lớp cân bằng, hai đặc trưng thời gian lấy log1p theo giây và số khoảng nghỉ giữ nguyên. Hai đối chứng là mô hình chỉ dùng số khoảng nghỉ và k-NN một lớp (k=3, khoảng cách trung bình, thang IQR với sàn 0,05 giây và 1 lần nghỉ) fit trên CALM. Mốc luôn dự đoán CALM dùng để đọc độ khó. Ngưỡng mỗi mô hình bằng phân vị 90% (higher) của điểm CALM trên tập hiệu chỉnh, chỉ cảnh báo khi điểm lớn hơn ngưỡng. Mức 10% là mục tiêu ở tập hiệu chỉnh.

**Chỉ số.** Báo AUROC, TP/FP/TN/FN, recall trên STRESS, tỷ lệ hỏi nhầm trên CALM và khoảng bootstrap 95% lấy lại mẫu theo người (2.000 lượt, seed 20261129). Đối chiếu thêm thứ hạng điểm STRESS so với CALM trong từng cặp có cùng ID người và ID bài gõ; hòa tính 0,5. Giữ kết quả yếu hoặc âm. Phạm vi suy luận chỉ gồm bài gõ trong thí nghiệm gốc. Dữ liệu chuyển tiền, thời gian màn hình ví bị ẩn và nhãn lừa đảo nằm ngoài bộ này.


Quy tắc kiểm tra chất lượng bổ sung trước khi có điểm test: loại và đếm riêng tệp nếu ID người hoặc bài gõ trong đoạn quan sát lệch với tên tệp, hoặc nếu đoạn này lỗi định dạng. Ví dụ phát hiện trong tập train: CALM_30_4.csv chuyển từ bài 4 sang bài 5 ở mẫu thứ 151.
