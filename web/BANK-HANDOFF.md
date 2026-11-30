# Bàn giao business-03 (C) · Claude Fable

Đã nối API thật cho danh bạ (thêm/đổi tên/xóa, mời lưu sau hoàn tất), thông báo (phân trang, đọc từng mục/tất cả), bàn chuyên viên (danh sách, timeline, so sánh, nhãn/ghi chú). Huy hiệu lấy số chưa đọc từ me sau thao tác ghi và mỗi 15 giây. Phạm vi Ca của tôi/Tất cả ca gửi scope=all xuyên suốt list/detail/compare/review; 403 ở bộ chọn phạm vi ẩn công tắc và trở lại ca của tôi. Ca chưa có assessment vẫn xem được chi tiết, hiển thị chưa thể so sánh khi API trả 409.

Đã đặt tên trợ năng cho hàng người nhận và điều hướng, avatar dùng hai từ đầu, biên nhận có nhãn người nhận. Trang chủ và chuyển tiền hiển thị thời hạn khóa từ account.restrictedUntil; chặn vào luồng khi còn khóa. Verify hiển thị risk.reasons[0].text trước nội dung hỏi; mã/điểm trong phần thu gọn. Bảng hóa đơn hư cấu ở bước xem lại tạm ngừng cả số đo cũ và số đo theo giai đoạn bằng telemetry.setAuxiliary; đóng bảng tiếp tục đo. Màn người dùng tối đa 480px; bàn chuyên viên hai cột ở 900px.

Kiểm tra: npm run build; node scripts/smoke.mjs; node e2e/bank-api.mjs. E2E gọi handler thật với SQLite, thêm CRUD danh bạ, đọc thông báo, ca/timeline/so sánh/review và scope all bị từ chối/được phép cùng che số tài khoản. Chưa chạy lại trình duyệt trong đợt này; cần kiểm tra trực quan 320/375/900px và cây trợ năng trên bản cuối.

Không sửa ba tệp v1, api/, risk/, scripts/; không thêm phụ thuộc; không commit hoặc chạy git ghi.


## Đợt hoàn thiện · business-03 (C) · 01/12/2026

Đã sửa theo lượt rà soát của Claude Fable:
- Dòng thời gian diễn giải quyết định rủi ro, lựa chọn/câu trả lời, sai PIN, hoàn tất và nhãn chuyên viên bằng tiếng Việt; kind lạ chỉ hiện tên, không đổ detail thô. Bốn số đo dùng giây (một chữ số thập phân) và lần, cả phần so sánh dùng cùng đơn vị.
- Phạm vi Ca của tôi/Tất cả ca mặc định ẩn, chỉ hiện sau khi gọi scope=all thành công; 403 ẩn và trở về phạm vi của tôi.
- Hỏi thêm và kết quả không còn thanh bước OTP. Dưới lý do hỏi thêm có câu cố định về tiền chưa rời ví và không kết luận người nhận lừa đảo.
- Thân thông báo định dạng các số nguyên từ bốn chữ số trước “đồng” theo vi-VN; giữ số đã định dạng.
- Khách thấy giải thích và nút Tạo tài khoản thay hai biểu mẫu đổi mật khẩu/PIN; điều hướng cho phép khách mở đăng ký.
- Đầu Lịch sử có mục thu gọn Lệnh chưa hoàn tất, lấy cases.list() mặc định phạm vi của tôi, lọc held/cancelled/verify; hiện trạng thái, người nhận, tiền và thời điểm, mới nhất trước.
- Đổi màn đưa focus tới tiêu đề; đổi bước chuyển tiền focus tiêu đề bước. Toast giữ vùng aria-live polite trong cây trợ năng khi trống. Lỗi chung và lỗi PIN gắn aria-describedby/aria-invalid.

Không thêm hàm API. e2e/bank-api.mjs bổ sung kiểm tra định dạng thông báo và ca verify/held xuất hiện trong danh sách dùng cho Lịch sử trong khi không ghi sổ.

Kiểm tra đợt này: npm run build, node scripts/smoke.mjs và node e2e/bank-api.mjs đều PASS. Chưa chạy lại trình duyệt hoặc trình đọc màn hình trong đợt này; bằng chứng 375px/1280px của đợt trước không thay thế kiểm tra trực quan bản sửa ở 320px.

Không sửa ba tệp v1, api/, risk/, scripts/; không thêm phụ thuộc, innerHTML hoặc tài sản ngoài CSP. Không commit và không chạy lệnh git ghi. Các ca không có risk_json chưa được máy chủ đưa vào cases.list(); mục Lệnh chưa hoàn tất hiển thị theo đúng dữ liệu endpoint hiện có.
