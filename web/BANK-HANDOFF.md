# Bàn giao C6 và nâng chất lượng giao diện · business-03 / role/web

Người điều phối: Claude Fable. Không commit, không chạy lệnh git ghi. Giữ nguyên `web/index.html`, `web/app.js`, `web/style.css`; không thêm phụ thuộc hoặc tệp build dự phòng.

## Kết quả dùng ngay

Mở `/bank.html`, chọn Dùng thử ngay. Trang chủ có thẻ tên/số tài khoản/sao chép/số dư ẩn hiện, bốn tác vụ SVG và năm giao dịch có tên đối ứng, thời điểm, dấu tiền. Chuyển tiền có tiến trình một dòng, avatar người nhận, nhãn cảnh báo/người mới, số tiền định dạng nghìn và ba mức nhanh, biên nhận, sáu ô PIN hỗ trợ tự nhảy/dán/xóa/phím mũi tên, biểu tượng năm nhánh. Nút quay lại nhỏ, khung xương tải và hướng dẫn màn trống.

Thông báo tự tắt sau 4,5 giây, chiếm vùng riêng trên điều hướng; nội dung chính cuộn trong `main`, không nằm phía dưới thông báo. Desktop giữ cột 480px; `#/analyst` dùng toàn chiều ngang từ 900px. Nhãn SANDBOX ở header mọi màn. SVG tự vẽ bằng createElementNS, nét 1,5px, không innerHTML hoặc style/script nội tuyến.

Cài đặt → Bàn chuyên viên (cũng có liên kết header ở màn rộng): hàng chờ điểm giảm dần, lọc hành động; chạm một ca để xem lý do/thanh điểm, bốn số đo, câu trả lời, timeline, ba chính sách và giải thích khoảng cách. Nhãn đánh giá ban đầu trống; lưu/sửa nhãn thêm sự kiện case.reviewed. Ca mẫu có verify 70, hold 100, block 125; hai ca có số đo và một ca thiếu số đo. Mức block của bộ ca dùng held theo tài liệu rủi ro.

## API và giới hạn fixture

Bổ sung `cases.list() → {cases: BankCase[]}`, `cases.get(id) → CaseDetail`, `cases.compare(id) → Comparison`, `cases.review(id,{review,note}) → {id,review,note}`. Mỗi ca có thêm `risk:{action,score,reasons:[{code,points,text}]}`; senderAnswer nullable theo hợp đồng. Case list không có timeline; detail có timeline tăng theo thời gian. Mọi hàm yêu cầu phiên, trả Promise và Error.status/message tiếng Việt. ID lạ trả 404; nhãn sai/ghi chú quá 1.000 ký tự trả 400. Review chỉ lưu nhãn/ghi chú/audit, không đổi tiền hoặc trạng thái. Không chọn nhãn thay chuyên viên.

Điểm risk không bị chặn ở 100 và tách biệt assessment.score [0,1] hoặc null. Compare giữ nguyên combined; thiếu phase sao chép combined; thiếu số đo explain=null. Đây là kết quả so sánh mẫu, không chạy risk/engine.js trong trình duyệt và không khẳng định kết quả mô hình thật.

Các ca C6 là bộ mẫu độc lập, không tự sinh từ lệnh chuyển tiền C3–C5. Ca và nhận xét lưu sessionStorage theo phiên; Dùng thử ngay đặt lại bộ mẫu. Chữ ký API có sẵn giữ nguyên. Các fixture cũ vẫn dùng số tài khoản 10 chữ số; riêng ca mới dùng số 12 chữ số Luhn theo v2. Không tuyên bố toàn bộ mock cũ đã tương thích API máy chủ.

Tất cả người dùng, tài khoản, OTP, số dư và phiên vẫn là mẫu trên trình duyệt, chưa gọi mạng. Bí mật mẫu chỉ trong bộ nhớ: reload trở lại sample-only-123 / 123456. OTP mẫu 246810, hạn hai phút. Không dùng bí mật thật.

## Kịch bản bàn giao trình duyệt

- Kiểm 320/375/900px: không cuộn ngang, tiến trình một dòng, vùng chạm từ 44px, chữ nội dung từ 15px/chữ phụ từ 12px; kiểm toast khi cuộn cuối danh sách và bàn phím mở.
- Trang chủ: sao chép trong HTTPS/localhost, ẩn/hiện số dư, bốn tác vụ và năm dòng tiền.
- Chuyển tiền: Lam Chi 100.000 hoàn tất; 5.555.555 thêm OTP; người nhận 0000000505/0000000606 hỏi thêm; 7.777.777 dừng; 9.999.999 tạm khóa (mỗi ca khóa dùng phiên mới). Các số này chỉ là trigger mẫu, không phải ngưỡng luật thật.
- Nhập/chèn/xóa số tiền có dấu nghìn, quay lại giữ dữ liệu; PIN sáu ô, dán 123456, xóa và phím mũi tên; cả ba câu trả lời hỏi thêm.
- Cài đặt → Bàn chuyên viên: lọc từng mức, mở ca, xem trường thiếu số đo, thử lưu khi chưa chọn nhãn, lưu và sửa ghi chú, quay lại ca và reload để kiểm lưu phiên.
- Lời nhắn `MẪU: mất phản hồi`: API mô phỏng 503 sau xử lý; UI chỉ xác nhận kết quả qua Kiểm tra lại trạng thái.

## Bằng chứng lượt này

- PASS `node --check` từng tệp JavaScript trong web/src và e2e/bank-contract.mjs.
- PASS `node e2e/bank-contract.mjs`: năm nhánh cũ, PIN/OTP, chống ghi nợ lặp, 503/getTransfer, CRUD, phiên, telemetry; thêm envelope/nullable/Luhn, ba mức risk, comparison, audit review, validation, bản sao dữ liệu và guard phiên cho cases.
- Không chạy npm run build, Chromium hoặc đường vòng. Người điều phối build và xem trình duyệt ngoài sandbox; chưa xác nhận hình học hoặc hành vi trình duyệt của bản này. bank-shell cũ cần cập nhật locator PIN sáu ô và vùng cuộn main trước khi dùng làm bằng chứng mới.

## Tệp thay đổi

- web/src/icons.js (mới), web/src/screens/analyst.js (mới).
- web/src/api.js, components.js, main.js.
- web/src/screens/auth.js, beneficiaries.js, history.js, home.js, notifications.js, settings.js, shared.js, transfer.js.
- web/styles/screens.css, e2e/bank-contract.mjs, web/BANK-HANDOFF.md.

## Ghép tiếp

Lane A/B thay fixture bằng API v2 thật, giữ chữ ký hàm hiện có và envelope cases; xác nhận mở rộng risk trong CaseDetail/CasesResponse. Không dùng mock dự phòng khi API lỗi. Điều phối build và kiểm các kích thước nêu trên trước nghiệm thu.
