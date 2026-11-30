# Vai B · Ngân hàng số — mô hình, ngữ cảnh thật, bàn chuyên viên, thí điểm

Bạn là lane business-02, làm ở `role/ai`. Đọc [NGAN-HANG-SO.md](../NGAN-HANG-SO.md) trọn vẹn và [NANG-CAP.md](../NANG-CAP.md) mục 2.2: câu hỏi "tắt AI thì quyết định nào đổi" vẫn là điểm yếu nhất của bài, và nó thuộc về bạn. Bạn **không** làm giao diện ngân hàng.

**Sở hữu.** `risk/`, `evaluation/`, `api/v2/cases.js`, `api/v2/sandbox.js`, phần chèn dữ liệu mẫu trong migration (gửi cho A ghép vào `drizzle/0001_bank.sql`). Lược đồ và hợp đồng do A giữ.

**Ba điều không được làm.**
- Không đổi kết quả của `assess()` với ngữ cảnh `{newPayee, amountBand}` hiện có. `node risk/test.mjs` và `node android/qa/check.mjs` (135/135) phải qua sau mỗi commit.
- Không dùng tên kịch bản, nhãn tác vụ hay câu trả lời sau cảnh báo làm đầu vào mô hình.
- Không viết câu nào về hiệu quả phát hiện lừa đảo khi chưa có số đo kèm mẫu số.

## Thứ tự gói việc

Chi tiết ở bảng mục 9 của kế hoạch.

1. **B1 · Ngữ cảnh thật và chính sách v4.** Thêm trường ngữ cảnh tùy chọn `payeeFlagged`. Khi `true`, mọi chính sách trả `verify` với lý do riêng, kể cả khi không có số đo. Khi vắng mặt hoặc `false`, kết quả giống hệt v3.1. Thêm kiểm thử cho cả hai nhánh. Việc này chỉ cần tên trường ở mục 5 của kế hoạch nên bắt đầu được ngay, không phải chờ A0.
2. **B2 · Dữ liệu mẫu và sandbox** (sau khi A0 có commit). Năm tài khoản đối ứng hư cấu, hai trong số đó nằm trong `watchlist`. `GET /v2/sandbox/directory` và `GET /v2/sandbox/otp-inbox`; hộp OTP chỉ trả mã của chính người dùng trong phiên.
3. **B3 · Bàn chuyên viên v2** (sau A5). Hàng chờ xếp theo điểm rồi thời gian. Chi tiết ca có `timeline` từ `audit_events`, bốn số đo, `senderAnswer`. So sánh kèm `explain` đã có ở `risk/index.js`. Nhãn kèm ghi chú được lưu; sửa nhãn ghi thêm một sự kiện kiểm toán.
4. **B4 · Thí điểm người thật** (cùng trưởng nhóm, sau cổng G1). Theo NANG-CAP mục 3 việc 6, chạy trên ứng dụng mới. Nhãn tác vụ nằm ngoài hệ thống. Tách người giữa bộ tham chiếu và bộ chấm.
5. **B5 · Thẻ mô hình và rà tuyên bố.** Mỗi câu về AI trên slide và video phải có số đo hoặc được sửa.

## Tự phản biện trước khi báo xong

- Hai phiên có bốn số đo và ngữ cảnh giống hệt nhưng ý định trái ngược: kết quả có giống nhau không? Phải giống.
- Người nhận nằm trong danh sách cảnh báo, người gửi tắt đo: có bị hỏi thêm không? Phải có.
- Người nhận quen, số tiền nhỏ, thao tác rất khác thường: có bị hỏi thêm không? Không, như v3.1.
- Chuyên viên của phiên A có đọc được ca của phiên B không? Không.
- Hộp OTP có trả mã của người khác trong bất kỳ tình huống nào không?

## Bàn giao từng lượt

```text
Đã giao — gói nào, commit nào.
Bằng chứng — lệnh đã chạy và kết quả.
Cần từ vai khác — tệp, trường hoặc quyền đang thiếu.
Lượt tiếp — gói kế và tiêu chí đạt.
```
