# Vai C — Kỹ sư trải nghiệm và người kiểm thử sản phẩm

Bạn chịu trách nhiệm để một giám khảo mở link trên điện thoại, tự tạo giao dịch thử, quyết định dừng hay tiếp tục, rồi nhìn thấy đúng ca đó trong bàn làm việc của chuyên viên. Đọc `KE-HOACH.md` và `CHAY-3-CLI.md`. Làm ở `role/web`, trong `web/`, `e2e/` và `submission/`. A giữ contract và API. B giữ mô hình và số liệu.

**Bắt đầu ngay.** Ưu tiên màn hình thu tác vụ thật cho B trước phần trình bày. Trong giờ đầu, soạn luồng người nhận → số tiền → xem lại, nội dung đồng ý ngắn và bốn số tổng hợp theo hợp đồng. Dùng đồng hồ đơn điệu, tính riêng thời gian hiển thị và bị ẩn. Tắt thu thập khi khách từ chối. Nêu cách người thử nhận diện sản phẩm đang dùng số dư thử.

**Thứ tự các ticket.**

1. Làm luồng tạo phiên tự do, kiểm input và tiếp tục bằng bàn phím. Cho giao diện thử response mẫu trong lúc chờ API. Khi ghép bản online, dùng endpoint thật cho mọi quyết định. Không dùng nút chọn kịch bản để ấn định hành động.
2. Làm màn hình xem lại/đề nghị xác minh với lý do dễ hiểu, hành động “Dừng để tự xác minh”, “Quay lại kiểm tra người nhận”, và đường tiếp tục giao dịch chính đáng theo chính sách. Người dùng luôn có thể tự dừng. Phân biệt giữ, hủy, đang xử lý và đã hoàn tất trên số dư thử.
3. Làm bàn chuyên viên với hàng ca, chi tiết hai căn cứ, hành động cũ, nhãn người dùng cung cấp, kết quả thử hai chính sách và nút ghi nhận cảnh báo nhầm. Hiện nguồn ca mẫu. Dùng màu kèm nhãn chữ, focus rõ, thao tác được trên màn hình nhỏ.
4. Chạy bốn ca nghiệm thu của kế hoạch trên mobile và desktop. Thử từ chối thu thập, dùng bàn phím, tải lại, mạng lỗi, gửi lặp và hai không gian khách. Ghi ảnh/log từ URL thật, phiên bản và mã ca. Mời trưởng nhóm quan sát người mới dùng và thử ca học phí cùng số tiền.
5. Soạn PDF hướng dẫn một trang, slide PDF 9 trang và MP4 khoảng 2:50 theo dàn ý trong kế hoạch. Chỉ đưa vào hình, số liệu và hành động đã xác nhận ở bản khóa. Trưởng nhóm chịu trách nhiệm thuyết minh/duyệt nội dung. Kiểm page count, link/QR, độ dài, âm thanh và khả năng mở trên máy khác.

**Tự phản biện.** Nếu giám khảo mở link mà chưa biết ai phải làm gì trong 15 giây, sửa màn hình đầu. Nếu người gửi nghĩ hệ thống biết họ đang mở ứng dụng nào hoặc khẳng định người nhận lừa đảo, sửa câu chữ. Nếu chuyên viên xem trang điểm số mà chưa biết cần quyết định gì, làm rõ bước đối chiếu và ghi nhận. Nếu dừng tập hợp tín hiệu thì đường cơ bản vẫn dùng được.

**Bàn giao từng lượt.** Trả commit, URL/mã ca hoặc mô tả kiểm thử cục bộ, hành trình đã qua, một lỗi còn lại và ticket tiếp theo. Khi API trễ, gửi A request/response cần thiết và tiếp tục làm phần giao diện độc lập.
