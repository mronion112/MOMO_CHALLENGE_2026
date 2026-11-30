# Phụ lục API: quan sát theo pha — chốt hợp đồng

## 1. Đầu vào và tương thích

Giữ nguyên `assess(context, features, policy)`, không thêm endpoint.

- `policy`: `baseline | combined`, mặc định `combined`.
- `features`: `null` hoặc object tương thích hiện tại.
- Các trường tổng hợp cũ `reviewVisibleMs`, `editReturns`, `hiddenCount`, `hiddenMs`: nullable, số nguyên an toàn không âm; giữ nguyên ngữ nghĩa.
- `features.phase` là object **tùy chọn**; có thể vắng mặt, không nhận `null`. Nếu hiện diện, phải có đủ và chỉ bốn khóa sau:

| Khóa | Miền giá trị nguyên |
|---|---|
| `amountVisibleMs` | `0..86400000` |
| `amountPauseCount` | `0..17280` |
| `reviewVisibleMs` | `0..86400000` |
| `reviewPauseCount` | `0..17280` |

`phase.reviewVisibleMs` độc lập với trường tổng hợp cùng tên. Không ép kiểu hoặc tự cắt ngưỡng; dữ liệu sai trả lỗi validation theo cơ chế hiện hành. Không gửi nhãn từ client.

## 2. Quy tắc đo

Một khoảng nghỉ là khoảng không có tương tác ý nghĩa, nằm giữa hai tương tác ý nghĩa hoặc ranh giới pha, dài **5.000–60.000 ms**, tính cả hai đầu. Mỗi khoảng hợp lệ tính đúng một lần; khoảng dài hơn 60 giây không tính, không chia thành nhiều khoảng để tăng đếm.

Tương tác ý nghĩa gồm nhập/sửa số tiền, chọn hành động nghiệp vụ hoặc chuyển pha; không gồm rê chuột, heartbeat hay render.

Hide, blur/away, mất mạng, bắt đầu analyst hoặc consent kết thúc đoạn đo. Khi trở lại, mở đoạn mới; không nối thời gian qua gián đoạn. Chỉ đếm đoạn có đủ hai mốc hợp lệ.

Thời gian hiển thị so sánh được chỉ cộng khi pha đang hiển thị, có focus, online và không ở analyst/consent. Không tính thời gian hidden. Không ghi giá trị, nội dung nhập hoặc nội dung tra cứu.

## 3. Đánh giá và phản hồi

Trả `compare = {baseline, combined, phase}` với cùng schema kết quả hiện hành.

- `baseline` giữ quy tắc ngữ cảnh. Từ `illustrative-policy-v3`, khi người nhận mới, số tiền trung bình và ví từng bị ẩn, `combined` yêu cầu k-NN tổng hợp vượt ngưỡng và thêm một trong hai căn cứ. Căn cứ thứ nhất là khoảng cách vẫn vượt ngưỡng khi đặt cả hai số đo rời ví về 0. Căn cứ thứ hai là dữ liệu pha hợp lệ có ít nhất hai khoảng nghỉ ở bước số tiền và một ở bước xác nhận. Điểm công bố vẫn tính từ bốn số đo quan sát được. Android 0.2.0 hỗ trợ căn cứ thứ nhất.
- Thiếu `phase`: `compare.phase` sao chép kết quả incumbent `combined`.
- Có `phase`: chỉ thử nghiệm trong medium band. Candidate yêu cầu đồng thời legacy kNN đạt ngưỡng incumbent, `amountPauseCount >= 2` và `reviewPauseCount >= 1`.
- Tra cứu lâu đơn độc không tạo candidate.

Xác nhận mặc định dùng incumbent `combined`; `phase` chỉ phục vụ quan sát, không đổi quyết định. Reason dùng tiếng Việt, ví dụ: “Thiếu dữ liệu pha; dùng kết quả hiện hành”.

## 4. Replay

Khi so sánh ca đã chốt, cột `combined` trả quyết định cùng phiên bản đã lưu lúc xác nhận. Hai phương án đối chiếu tính trên dữ liệu gốc và hiển thị phiên bản riêng. Bản ghi thiếu pha áp dụng fallback trên.
