# Bàn giao business-03 (C) · Claude Fable

Đã nối API thật cho danh bạ (thêm/đổi tên/xóa, mời lưu sau hoàn tất), thông báo (phân trang, đọc từng mục/tất cả), bàn chuyên viên (danh sách, timeline, so sánh, nhãn/ghi chú). Huy hiệu lấy số chưa đọc từ me sau thao tác ghi và mỗi 15 giây. Phạm vi Ca của tôi/Tất cả ca gửi scope=all xuyên suốt list/detail/compare/review; 403 ở bộ chọn phạm vi ẩn công tắc và trở lại ca của tôi. Ca chưa có assessment vẫn xem được chi tiết, hiển thị chưa thể so sánh khi API trả 409.

Đã đặt tên trợ năng cho hàng người nhận và điều hướng, avatar dùng hai từ đầu, biên nhận có nhãn người nhận. Trang chủ và chuyển tiền hiển thị thời hạn khóa từ account.restrictedUntil; chặn vào luồng khi còn khóa. Verify hiển thị risk.reasons[0].text trước nội dung hỏi; mã/điểm trong phần thu gọn. Bảng hóa đơn hư cấu ở bước xem lại tạm ngừng cả số đo cũ và số đo theo giai đoạn bằng telemetry.setAuxiliary; đóng bảng tiếp tục đo. Màn người dùng tối đa 480px; bàn chuyên viên hai cột ở 900px.

Kiểm tra: npm run build; node scripts/smoke.mjs; node e2e/bank-api.mjs. E2E gọi handler thật với SQLite, thêm CRUD danh bạ, đọc thông báo, ca/timeline/so sánh/review và scope all bị từ chối/được phép cùng che số tài khoản. Chưa chạy lại trình duyệt trong đợt này; cần kiểm tra trực quan 320/375/900px và cây trợ năng trên bản cuối.

Không sửa ba tệp v1, api/, risk/, scripts/; không thêm phụ thuộc; không commit hoặc chạy git ghi.
