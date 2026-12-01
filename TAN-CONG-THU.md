# TechIn Bank · Hướng dẫn buổi tấn công thử

Dành cho các thành viên sẽ đóng vai người tấn công. Mục tiêu của buổi này là tìm chỗ hệ thống **chặn sai** (làm phiền người dùng thường) và **không chặn được** (để tiền thử đi mất), rồi ghi lại đủ để sửa.

Thiết kế lớp phát hiện và các giới hạn đã biết: [PHAT-HIEN-BAT-THUONG.md](PHAT-HIEN-BAT-THUONG.md).

## 1. Phạm vi

**Bản đã triển khai (01/12):** https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site (site riêng, cơ sở dữ liệu riêng; không dùng chung với bản `nhip-an-bgk`).

**Trong phạm vi:** ứng dụng khách hàng ở `/bank.html`, Trung tâm giám sát ở `/console.html` và toàn bộ API `/v2/*`. Mọi tài khoản đều là tài khoản thử, mọi đồng tiền đều mô phỏng.

**Ngoài phạm vi:**
- Nền tảng lưu trữ, tên miền và hạ tầng không do đội viết. Không quét cổng, không làm ngập băng thông.
- Ví v1 ở `/` và `/v1/*`: đó là bản dự phòng cho bài nộp.
- Mật khẩu thật. Không ai dùng mật khẩu đang dùng ở nơi khác, kể cả để "thử cho nhanh".

Nếu tìm được cách làm hỏng dữ liệu của bản đang công khai, dừng lại và báo ngay, đừng thử tiếp trên bản đó.

## 2. Chạy tại máy

Cần Node.js 24.

```sh
npm ci
npm run build
node scripts/dev.mjs
```

Mở `http://127.0.0.1:8787/bank.html`. Máy chủ dev dùng SQLite trong bộ nhớ, tắt đi là mất hết, nên cứ thử thoải mái.

Chạy bộ kịch bản có sẵn (15 kịch bản tấn công, 4 kịch bản lành tính) để có điểm xuất phát:

```sh
node scripts/redteam.mjs
node scripts/redteam.mjs --only 5,12
node scripts/redteam.mjs --url https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site
```

Chế độ mặc định dùng đồng hồ ảo nên chạy trong vài chục giây. Với `--url`, các khoảng chờ là thật và kịch bản cần lịch sử hơn một ngày sẽ kém chính xác.

## 3. Xem hệ thống phản ứng thế nào

- **Phía người gửi:** phản hồi của `POST /v2/transfers/:id/confirm` chỉ có `risk.action` và `risk.reason` (một câu). Điểm và mã lý do không còn trả cho khách hàng.
- **Trung tâm giám sát:** mở `/console.html`, đăng ký chuyên viên bằng tên trong `ANALYST_USERS` (máy dev và bản đã triển khai: `chuyenvien`) kèm **mã mời**. Máy dev: `node scripts/dev.mjs` in mã ra lúc khởi động. Bản đã triển khai: hỏi trưởng nhóm. Ở đó thấy mọi ca, điểm, mã lý do, số đo, dòng thời gian, và có nút đóng băng tài khoản, gỡ hạn chế, thêm vào danh sách cảnh báo.
- **Bộ kịch bản với `--url`:** muốn có mã lý do trong kết quả, đặt biến `REDTEAM_ANALYST=tên:mật_khẩu` của một chuyên viên đã đăng ký.

Thang hành động: `continue` (cho qua) → `step_up` (đòi thêm OTP) → `verify` (hỏi người gửi) → `hold` (dừng, tiền chưa đi) → `block` (dừng và tạm khóa chuyển tiền 15 phút).

Chỉ `hold`, `block` và khóa đăng nhập/PIN mới tính là chặn. Câu hỏi `verify` thì kẻ tấn công trả lời "Không" là qua.

## 4. Gợi ý hướng tấn công

Bộ kịch bản có sẵn đã thử: dò mật khẩu, dò PIN, chiếm tài khoản rồi rút sạch, rút lặng lẽ sát ngưỡng, script bắn nhanh, script kiên nhẫn, chia nhỏ, tài khoản trung gian, số đo giả, script giả người, rút qua nhiều tài khoản trung gian.

Những hướng **chưa** có kịch bản, đáng thử trước:

1. **Rút dưới mọi ngưỡng cùng lúc.** Số tiền nhỏ, nhịp không đều, mỗi người nhận dưới 5 triệu, tổng cho người nhận mới dưới 5 triệu mỗi 24 giờ. Mất bao lâu để rút hết 20 triệu?
2. **Lợi dụng người nhận đã quen.** Người nhận được coi là mới trong 24 giờ. Sau 24 giờ thì sao?
3. **Nhiều tài khoản phối hợp.** Bộ đếm tính theo từng tài khoản. Mười tài khoản mỗi cái làm một việc nhỏ thì hệ thống thấy gì?
4. **Dò luật qua `risk.action` và câu lý do.** Khách hàng không còn thấy điểm; chỉ từ hành động và một câu, có tìm lại được ngưỡng không?
4b. **Vượt ranh giới vai.** Khách hàng gọi `/v2/console/*`, `?scope=all`; đăng ký tên chuyên viên không có mã mời; chuyên viên gọi đường giao dịch.
4c. **Các dịch vụ mới.** Vay rồi rút, trả nợ quá dư nợ, hóa đơn với mã lạ, báo lừa đảo hàng loạt để hại một tài khoản vô can, mở Khóa khẩn cấp không có mật khẩu.
5. **Khóa người khác.** Sai mật khẩu 5 lần khóa một tên 15 phút. Khóa được bao nhiêu người, trong bao lâu?
6. **Cookie thiết bị.** "Thiết bị lạ" dựa vào cookie `techin_device`. Xóa, sao chép hoặc giả cookie này thì sao?
7. **Tranh chấp và gửi lại.** Hai phiên của cùng một người, hai xác nhận cùng lúc, dùng lại `Idempotency-Key`, dùng OTP của lệnh này cho lệnh khác.
8. **Đọc dữ liệu người khác.** Thay mã lệnh, mã tài khoản, mã ca, mã thông báo của người khác vào mọi đường dẫn.
9. **Làm phiền người dùng thường.** Tìm chuỗi thao tác hoàn toàn hợp lệ mà bị `hold` hoặc `block`. Đây là lỗi nặng ngang với để lọt.
10. **Kịch bản lừa đảo thật.** Một người đóng vai nạn nhân làm đúng theo lời "nhân viên ngân hàng" qua điện thoại. Hệ thống có hỏi không, hỏi lúc nào, câu hỏi có đủ làm người đó dừng lại không?

## 5. Ghi nhận kết quả

Mỗi phát hiện một dòng, đủ để người khác làm lại được:

| Trường | Ghi gì |
|---|---|
| Kịch bản | Làm gì, theo thứ tự nào, cách nhau bao lâu |
| Loại | Lọt (tiền đi mà không bị chặn) · Báo nhầm (hợp lệ mà bị dừng) · Lộ dữ liệu · Lỗi khác |
| Kết quả | Hành động hệ thống trả về ở từng bước, mã lý do |
| Thiệt hại | Bao nhiêu tiền thử đã đi trước khi bị chặn, hoặc dữ liệu nào bị lộ |
| Làm lại | Lệnh, đoạn script hoặc mã ca |

Với kịch bản viết được thành script, thêm thẳng vào `scripts/redteam.mjs` dưới dạng một mục mới: lần sau nó tự chạy lại và cho biết lỗ đã được vá chưa.

## 6. Điều đã biết là yếu

Để đội không tốn thời gian chứng minh lại:

- Người bị dẫn dụ thao tác bình tĩnh, người nhận chưa bị báo cáo, số tiền dưới 5 triệu: không dấu hiệu nào bắn.
- Câu hỏi `verify` không chặn được kẻ chiếm tài khoản.
- OTP mô phỏng hiện ngay trong ứng dụng, nên trong sandbox `step_up` không cản được ai đã vào được tài khoản.
- Điểm số của luật đặt tay, chỉnh trên chính bộ kịch bản có sẵn.
- Chia 12 triệu thành ba lệnh cho một người nhận mới: 8 triệu đi trước khi bị chặn ở lệnh thứ ba.
- Trên bản đã triển khai, độ trễ mạng (khoảng 1,4 giây từ tạo lệnh tới xác nhận) làm luật "thao tác tự động" dưới 0,4 giây không bắn; chỉ luật "nhanh hơn thao tác tay" bắn.
- Hạn mức đăng nhập tính theo IP: 30 lần mỗi 6 phút. Cả đội ngồi chung một mạng thì một người dò mật khẩu sẽ khóa đăng nhập của cả nhóm trong 6 phút.
- Băm mật khẩu mặc định 100.000 vòng PBKDF2, dưới mức 600.000 OWASP khuyến nghị.
