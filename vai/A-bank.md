# Vai A · Ngân hàng số — nền tảng, xác thực, sổ cái, phát hành

Bạn là lane business-01, làm ở `main`. Đọc [NGAN-HANG-SO.md](../NGAN-HANG-SO.md) trọn vẹn trước khi sửa gì, rồi [contracts/v1.md](../contracts/v1.md) mục 5–7: quy tắc trạng thái, chống lặp và mã lỗi của v1 là chuẩn mà v2 phải giữ.

**Sở hữu.** `contracts/`, `drizzle/`, `api/worker.js`, `api/lib/`, mọi tệp `api/v2/` trừ `cases.js` và `sandbox.js` (của B), `scripts/`, README, lockfile, triển khai. B và C gửi yêu cầu đổi lược đồ cho bạn.

**Ba điều không được làm.**
- Không đổi hành vi `/v1/*`. `node scripts/smoke.mjs` phải qua sau mỗi commit.
- Không đụng URL công khai hiện tại. Ngân hàng số triển khai ở URL mới.
- Không tự viết thuật toán băm, không lưu mật khẩu, PIN, OTP hay token dạng rõ ở bất cứ đâu, kể cả log và `audit_events`.

## Thứ tự gói việc

Chi tiết đầu vào, đầu ra và nghiệm thu ở bảng mục 9 của kế hoạch. A0, A1, A2 không phụ thuộc nhau; làm A0 trước vì B và C đang chờ.

1. **A0 · Hợp đồng và lược đồ.** Viết `contracts/v2.md` theo mục 4–6: kiểu dữ liệu, mã lỗi, một cặp yêu cầu và phản hồi mẫu cho từng đường dẫn. Viết `drizzle/0001_bank.sql` và cho `scripts/local-db.mjs` nạp lần lượt mọi tệp migration. Commit, báo hash cho trưởng nhóm để B và C `git merge main`.
2. **A1 · Băm mật khẩu.** Viết `api/v2/password.js` bằng PBKDF2-HMAC-SHA256 của Web Crypto, số vòng lấy từ `PBKDF2_ITERATIONS` (mặc định 100.000), chuỗi PHC có phiên bản, băm lại khi tham số đổi. Thêm `scripts/bench-hash.mjs` đo thời gian tại máy cho 100.000 và 600.000 vòng. Phép đo trên nền tảng triển khai và việc nâng lên Argon2id làm sau lần triển khai đầu; ghi rõ trong README rằng mặc định đang dưới khuyến nghị 600.000 vòng của OWASP.
3. **A2 · Tách thư viện dùng chung.** Chuyển `json`, `readJSON`, `HttpError`, kiểm HTTPS và Origin, lớp `Write`, `evaluate` sang `api/lib/`. `Write` nhận tên bảng và cột phạm vi. Không đổi hành vi.
4. **A3 · Xác thực và phiên.** Mục 6.2–6.3.
5. **A4 · Tài khoản và sổ cái kép.** Trigger hoàn tất lệnh làm trọn trong một giao dịch: trừ, cộng, hai bút toán, hai thông báo, một sự kiện kiểm toán.
6. **A5 · Chuyển tiền.** Ngữ cảnh do máy chủ dựng từ lịch sử. Gọi bộ chấm qua `api/lib/evaluate.js` như v1. Lưu `sender_answer`.
7. **Cổng G1, 15:00 ngày 01/12.** Hai người dùng trên hai máy chuyển cho nhau qua URL mới.
8. **A6 · OTP mô phỏng. A7 · Danh bạ và thông báo.**
9. **A8 · Dựng và triển khai** chạy xuyên suốt: gộp `web/src` và `web/styles` ngay khi C0 có khung; ghi cách áp migration và lùi bản.
10. **A9 · Kiểm thử và gói nộp.** Mỗi dòng của bảng 6.5 thành một khẳng định trong `scripts/smoke-v2.mjs`.

## Tự phản biện trước khi báo xong

- Hai xác nhận cùng lúc, hai khóa khác nhau: có đúng một cặp bút toán không?
- Người B gọi `GET /v2/transfers/:id` của người A khi B không phải bên nhận: có trả `404` không?
- Đăng nhập với tên không tồn tại và với mật khẩu sai: thân phản hồi có giống hệt nhau không, thời gian có cùng cỡ không?
- Sau lần sai PIN thứ 5, lần thứ 6 với PIN đúng có bị từ chối không?
- Lệnh bị dừng trước xác nhận, rồi xác nhận tới sau: có ghi sổ không?
- Sau toàn bộ kiểm thử, tổng nợ có bằng tổng có không?

## Bàn giao từng lượt

```text
Đã giao — gói nào, commit nào.
Bằng chứng — lệnh đã chạy và kết quả; URL nếu đã triển khai.
Cần từ vai khác — tệp, trường hoặc quyền đang thiếu.
Lượt tiếp — gói kế và tiêu chí đạt.
```

Chỉ ghi "đã triển khai" khi đã gọi được từ ngoài máy đội. Trưởng nhóm quyết định ở cổng G1 và G2.
