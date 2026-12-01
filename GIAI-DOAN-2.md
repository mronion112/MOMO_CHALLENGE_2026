# TechIn Bank · Giai đoạn 2

Soạn 11:20 ngày 01/12/2026, nối tiếp [NGAN-HANG-SO.md](NGAN-HANG-SO.md). Ba thay đổi: tách hẳn ứng dụng khách hàng và ứng dụng giám sát; phát hiện hành vi chạy nền ở phía khách hàng; trang chủ có đủ dịch vụ như một ứng dụng ngân hàng. Tài liệu này là hợp đồng chung cho ba lane; chỗ nào lệch thì nêu trong báo cáo.

> **Trạng thái 11:50 ngày 01/12.** Cả năm gói P2-A1, A2, B1, C1, C2 và phần của Fable đã xong, nằm trên `main` (commit `749fcbe`). Mười bộ test qua; `scripts/redteam.mjs` đạt 15 kịch bản tấn công và 4 lành tính. Đã xem trên trình duyệt với máy chủ dev: trang chủ 12 dịch vụ, vay 5 triệu (dư nợ 5.150.000 ₫), tra hóa đơn, các màn Quét QR, Nhận tiền, Smart OTP, Khóa khẩn cấp, Báo lừa đảo, Hạn mức; phiên khách hàng bị từ chối ở `/console.html`; đăng ký chuyên viên bằng mã mời; Tổng quan và Hàng chờ của Trung tâm giám sát với dữ liệu thật. Chưa xem: camera quét QR, trả nợ, mở khóa khẩn cấp, các nút hành động của chuyên viên (mới qua kiểm thử mức API), và bản triển khai. Một lỗi tìm thấy khi dùng thử đã sửa: các lượt tự làm mới của Trung tâm giám sát bị ghi vào nhật ký kiểm toán.
>
> **Cập nhật 16:45 ngày 01/12.** Sau khối trên: đã xem trên trình duyệt khóa và mở khóa khẩn cấp cùng các nút hành động của chuyên viên (sửa hai lỗi hiển thị trạng thái tài khoản nhận); đã thêm manifest và biểu tượng để cài lên màn hình chính; đã triển khai công khai tại https://techin-bank-sandbox.minh-nguyen-5105.chatgpt.site và đẩy mã lên GitHub. Vẫn chưa xem: camera quét QR, trả nợ trên trình duyệt, máy thật. Trạng thái đầy đủ ở đầu [NGAN-HANG-SO.md](NGAN-HANG-SO.md).
>
> **Cập nhật sau mốc triển khai.** Engine `risk-engine-v3`, benchmark 10.000 episode và màn cảnh báo chuyển tiền đã được triển khai lên site sandbox tối 01/12. Kết quả hiện hành: full locked episode accuracy 74,99% / recall 49,94%; fraud-detection scope 100% episode-level trên 1.086 ca sau exclusions đã nêu; transaction-level recall 37,48% / 50%. Worker integration qua 4/4. Chi tiết, lệnh chạy và ảnh demo ở [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md). Các số 100% là độ phủ luật trên kịch bản tổng hợp; xem bảng độ bền trong báo cáo.

## 1. Hai ứng dụng, hai vai

| | Ứng dụng khách hàng | Ứng dụng giám sát |
|---|---|---|
| Địa chỉ | `/bank.html` | `/console.html` |
| Mã nguồn | `web/src/`, `web/styles/` | `web/console/` |
| Người dùng | Khách hàng (`role: customer`) | Chuyên viên (`role: analyst`) |
| Dáng | Điện thoại trước, cột 480 px | Màn rộng trước, nhiều cột |
| Thấy gì về rủi ro | Hành động và một câu lý do | Điểm, mã lý do, số đo, dòng thời gian, mọi ca |

- **Vai** do máy chủ quyết định: tên đăng nhập nằm trong `ANALYST_USERS` là chuyên viên, còn lại là khách hàng. `GET /v2/me` trả thêm `role`.
- **Đăng ký tên chuyên viên cần mã mời**: thân đăng ký có thêm `inviteCode`, so với biến `ANALYST_INVITE` bằng phép so thời gian hằng. Sai, thiếu, hoặc biến chưa đặt thì trả 403. Việc này đóng lỗ "ai đăng ký tên đó trước thì thành chuyên viên".
- **Sau đăng nhập**: ứng dụng khách hàng thấy `role: analyst` thì chuyển sang `/console.html`; ứng dụng giám sát thấy `role: customer` thì báo "Tài khoản này không có quyền giám sát" kèm đường về `/bank.html`.
- **Chặn ở máy chủ, không chỉ ở giao diện**: chuyên viên gọi các đường giao dịch (chuyển tiền, nạp, vay, hóa đơn, danh bạ) nhận 403; khách hàng gọi `/v2/console/*` hoặc `?scope=all` nhận 403.
- **Khách hàng không còn thấy điểm và mã lý do.** Phản hồi `confirm`, `respond`, `GET /v2/transfers/:id` và `GET /v2/cases` (phạm vi của tôi) trả `risk: { action, reason }`, trong đó `reason` là câu đầu tiên của bộ máy. Đầy đủ `{ action, score, reasons[] }` chỉ có ở phạm vi chuyên viên.

## 2. Dịch vụ trên trang chủ

Mười hai ô, ô nào cũng chạy thật trong sandbox.

| Ô | Việc nó làm | Cần backend mới |
|---|---|---|
| Chuyển tiền | Chuyển trong nước giữa các tài khoản TechIn Bank (đã có) | — |
| Quét QR | Đọc mã nhận tiền rồi điền sẵn lệnh chuyển. Dùng camera khi trình duyệt có `BarcodeDetector`; luôn có ô dán mã và mã mẫu | — |
| Nhận tiền | Số tài khoản, mã nhận tiền dạng chữ để chia sẻ, tùy chọn số tiền và lời nhắn | — |
| Nạp thử | Đã có | — |
| Hóa đơn | Chọn đơn vị, nhập mã khách hàng, tra hóa đơn hư cấu, trả bằng một lệnh chuyển thường nên vẫn qua bộ máy rủi ro | Có |
| Vay nhanh | Xem hạn mức, chọn số tiền và kỳ hạn, xác nhận bằng PIN, tiền về tài khoản; trả nợ | Có |
| Smart OTP | Mã OTP đang hiệu lực của các lệnh đang chờ (hộp OTP mô phỏng thành một màn riêng) | — |
| Sao kê | Đã có | — |
| Danh bạ | Đã có | — |
| Khóa khẩn cấp | Tự khóa mọi lệnh chuyển đi bằng một chạm; mở lại cần mật khẩu | Có |
| Báo lừa đảo | Báo một số tài khoản kèm loại lừa đảo; từ hai người báo trở lên, người khác chuyển tới sẽ bị hỏi | Có |
| Hạn mức | Hạn mức ngày, đã dùng hôm nay, ngưỡng OTP và ngưỡng hỏi thêm | Có |

Mã nhận tiền là chuỗi `techinbank://pay?acc=<số tài khoản>&amount=<số nguyên>&note=<văn bản đã mã hóa URL>`; `amount` và `note` không bắt buộc. Không vẽ ảnh QR ở bản này: chưa có cách kiểm bộ mã hóa QR trên máy phát triển, nên ô Nhận tiền hiển thị mã dạng chữ và nút sao chép.

Không làm: tiết kiệm, thẻ, chuyển liên ngân hàng, nạp điện thoại. Mỗi thứ cần thêm loại tài khoản hoặc đối tác mô phỏng; để sau buổi tấn công thử.

## 3. Phát hiện hành vi chạy nền

- **Mặc định bật** cho mọi tài khoản. Màn chào mừng và màn đăng ký nói rõ một câu: "TechIn Bank đo thời gian và nhịp thao tác trong ứng dụng để phát hiện giao dịch bất thường. Không ghi phím bấm, không đọc ứng dụng khác." Cài đặt có công tắc tắt; tắt thì máy chủ vẫn chấm bằng dữ kiện phía máy chủ.
- **Số đo cũ giữ nguyên** (bốn số đo ở bước xem lại, hai số đo theo bước).
- **Số đo mới ở bước nhập người nhận và số tiền**, gửi trong `features.passive`:

```ts
passive?: {
  payeeEntryMs: number;     // từ lần gõ đầu tới lần gõ cuối trong ô số tài khoản, 0..600000
  payeePauseCount: number;  // số quãng dừng 1,5–10 giây giữa hai lần gõ trong ô đó, 0..100
  payeePasted: 0 | 1;       // có dán vào ô đó
  amountEntryMs: number;    // tương tự cho ô số tiền, 0..600000
}
```

  Chọn người nhận từ danh bạ hoặc quét mã thì `payeeEntryMs = 0`, `payeePauseCount = 0`, `payeePasted = 0`. Không ghi ký tự nào được gõ.
- **Máy chủ** nhận `passive` tùy chọn trong `features` (kiểm kiểu và khoảng như trên, sai thì 400), lưu nguyên trong `features_json`. Bộ chấm k-NN không đọc `passive`; chỉ bộ máy rủi ro đọc.
- **Luật mới trong bộ máy** (Fable làm): số tài khoản người nhận mới được gõ ngắt quãng từng đoạn như đang nghe đọc qua điện thoại; vừa vay xong đã chuyển phần lớn cho người nhận mới; người nhận bị nhiều người báo.
- **Thông báo bảo mật chạy nền phía máy chủ**: đăng nhập từ thiết bị chưa từng thấy tạo một thông báo loại `security` cho chủ tài khoản.

## 4. API mới

Mọi đường dẫn ghi cần `Idempotency-Key` như hiện tại. Lỗi vẫn là `{error}` tiếng Việt.

### 4.1 Khách hàng

| Đường dẫn | Thân → kết quả |
|---|---|
| `GET /v2/me` | thêm `role`; mỗi tài khoản thêm `userLocked: boolean` |
| `POST /v2/me/lock` | `{}` → `{ userLocked: true }`. Trong lúc khóa, tạo và xác nhận lệnh trả 423 kèm `lockedByUser: true` |
| `POST /v2/me/unlock` | `{ password }` → `{ userLocked: false }`; sai mật khẩu tính vào giới hạn thử đăng nhập. Khách dùng thử mở khóa bằng PIN: `{ pin }` |
| `GET /v2/me/sessions` | → `{ sessions: [{ id, createdAt, lastSeenAt, current }] }` |
| `DELETE /v2/me/sessions/:id` | → `{ ok: true }`; không xóa được phiên của người khác (404) |
| `GET /v2/me/limits` | → `{ transferPerDay, transferUsedToday, topupPerDay, topupUsedToday, otpFrom, askFrom }` |
| `GET /v2/bills/billers` | → `{ billers: [{ id, name, category, accountNumber }] }`; bốn đơn vị hư cấu: điện, nước, internet, học phí |
| `GET /v2/bills/lookup?biller=&code=` | `code` 6–12 chữ số → `{ billId, biller, customerCode, period, amount, dueAt }`. Hóa đơn sinh tất định từ mã (HMAC), số tiền 150.000–3.000.000 đồng, tròn nghìn. Trả tiền bằng `POST /v2/transfers` tới `accountNumber` của đơn vị với lời nhắn `HD <billId>` |
| `GET /v2/loans/offer` | → `{ maxAmount, minAmount, terms: [3, 6, 12], annualRatePercent, activeLoan: Loan \| null }`. Lãi suất là số minh họa |
| `POST /v2/loans` | `{ amount, termMonths, pin }` → 201 `{ loan, balance }`. Một khoản đang vay mỗi người; giải ngân qua sổ cái kép từ tài khoản hệ thống; ghi `loan.disbursed` |
| `GET /v2/loans` | → `{ loans: Loan[] }` |
| `POST /v2/loans/:id/repay` | `{ amount, pin }` → `{ loan, balance }`; không trả quá dư nợ; hết nợ thì `status: 'closed'` |
| `POST /v2/reports` | `{ accountNumber, category, note? }`, `category ∈ impersonation, investment, job, romance, other` → 201 `{ id }`. Mỗi người một báo cáo cho mỗi tài khoản; tối đa 10 báo cáo mỗi ngày |

```ts
type Loan = { id: string; principal: number; termMonths: number; annualRatePercent: number;
  monthlyPayment: number; outstanding: number; status: 'active' | 'closed'; disbursedAt: number };
```

### 4.2 Chuyên viên (`/v2/console/*`, chỉ `role: analyst`)

| Đường dẫn | Kết quả |
|---|---|
| `GET /v2/console/summary` | `{ windowMs: 86400000, transfers: { total, byAction: { continue, step_up, verify, hold, block } }, alertsPer1000, heldAmount, restrictedAccounts, frozenAccounts, topRules: [{ code, count }], failedLogins, generatedAt }` |
| `GET /v2/console/events?after=` | `{ events: [{ id, kind, at, userDisplayName, transferId, summary }], cursor }` — 50 sự kiện kiểm toán mới nhất của mọi người dùng, mới trước; `summary` là câu tiếng Việt ngắn do máy chủ dựng, không chứa bí mật |
| `GET /v2/cases?scope=all&action=&status=&q=&cursor=` | như hiện tại, thêm lọc và phân trang 30 dòng; mỗi ca có thêm `from.accountId`, `to.accountId`, `from.status`, `to.flagged`, `to.reports` |
| `GET /v2/cases/:id`, `POST …/compare`, `POST …/review` | như hiện tại |
| `POST /v2/console/accounts/:accountId/freeze` | `{ reason }` → `{ status: 'frozen' }`; tài khoản đóng băng không gửi, không nhận |
| `POST /v2/console/accounts/:accountId/unfreeze` | `{}` → `{ status: 'active' }` |
| `POST /v2/console/accounts/:accountId/unrestrict` | `{}` → `{ restrictedUntil: null }` |
| `GET /v2/console/watchlist` | `{ entries: [{ accountId, number, displayName, reason, source, reports }] }` |
| `POST /v2/console/watchlist` | `{ accountNumber, reason }` → 201; nguồn `analyst` |
| `DELETE /v2/console/watchlist/:accountId` | chỉ gỡ được mục nguồn `analyst` |

Mọi hành động của chuyên viên ghi một `audit_events` loại `console.*` kèm người thực hiện.

### 4.3 Lược đồ (`drizzle/0003_phase2.sql`)

Bảng `loans`, bảng `reports` (duy nhất theo người báo và tài khoản), `accounts.user_locked`, cho phép `watchlist.source = 'analyst'` kèm `added_by`, và mọi chỉ mục cần cho các truy vấn trên. Trigger bất biến của `accounts` phải cho đổi `user_locked` và `status`.

## 5. Gói việc

| Gói | Ai | Nội dung | Xong khi |
|---|---|---|---|
| **P2-A1** | Lane A (business-01, `main`) | Mục 1 phía máy chủ; `features.passive`; mục 4.2; khóa khẩn cấp, phiên, hạn mức, thông báo thiết bị mới; migration 0003 đủ cho cả A2 | `smoke-v2.mjs` có khẳng định cho từng dòng; khách hàng gọi `/v2/console/*` nhận 403; chuyên viên gọi đường giao dịch nhận 403; phản hồi của khách hàng không còn `score` hay `code` |
| **P2-A2** | Lane A | Hóa đơn, vay, báo lừa đảo | Vay giải ngân và trả nợ giữ sổ cái cân; hóa đơn cùng mã cho cùng kết quả; báo trùng trả 409 |
| **P2-C1** | Lane C (business-03, `role/web`) | Lưới 12 dịch vụ; bỏ bàn chuyên viên khỏi ứng dụng khách hàng; chuyển hướng theo vai; đo nền mặc định bật và `passive`; Quét QR, Nhận tiền, Smart OTP | Trang chủ đủ 12 ô ở 320 px không cuộn ngang; `features.passive` đúng kiểu; chuyên viên đăng nhập ở `/bank.html` được đưa sang `/console.html` |
| **P2-C2** | Lane C | Hóa đơn, Vay nhanh, Khóa khẩn cấp, Báo lừa đảo, Hạn mức, quản lý phiên trong Cài đặt | Mỗi màn đi hết đường chính và một đường lỗi qua `e2e/bank-api.mjs` |
| **P2-B1** | Lane B (business-02, `role/ai`) | Ứng dụng giám sát ở `web/console/`: đăng nhập, Tổng quan, Hàng chờ và chi tiết ca với hành động, Danh sách cảnh báo, luồng sự kiện tự làm mới 5 giây | Chạy trên API mục 4.2; dùng được ở 1280 px và không vỡ ở 768 px; không `innerHTML`; không tài sản ngoài |
| **P2-F** | Fable | Kế hoạch này; khung `web/console` và đường build; luật mới và dữ kiện mới trong bộ máy rủi ro; cập nhật `scripts/redteam.mjs`; ghép nhánh, chạy lại kiểm thử, xem trên trình duyệt | Mọi bộ test và mọi kịch bản tấn công thử qua trên bản ghép |

Thứ tự: A1, C1, B1 chạy song song ngay. A2 sau A1. C2 sau khi A2 đã ghép. Các lane không commit; Fable kiểm rồi commit và ghép.

Quyền sở hữu tệp: A giữ `api/` (trừ `api/v2/risk-facts.js`), `drizzle/`, `contracts/`, `scripts/` (trừ `redteam.mjs`). C giữ `web/src/`, `web/styles/`, `web/bank.html`, `e2e/`. B giữ `web/console/`. Fable giữ `risk/`, `api/v2/risk-facts.js`, `scripts/redteam.mjs`, `scripts/build.mjs`, `web/console.html`.

## 6. Ràng buộc chung

- Thương hiệu TechIn Bank, thiết kế riêng theo `web/styles/tokens.css`; không sao chép bố cục, màu, biểu tượng hay câu chữ của ngân hàng thật. Nhãn "Sandbox · tiền mô phỏng" ở mọi màn của cả hai ứng dụng.
- CSP `default-src 'self'`: không script hay style nội tuyến, không tài sản ngoài, không `innerHTML`.
- Ví v1 (`/`, `/v1/*`) không đổi hành vi.
- Không thêm phụ thuộc npm.
- Không ghi mật khẩu, PIN, OTP, token vào log, `audit_events` hay phản hồi.
