# Báo cáo MVP chống giao dịch bất thường

Ngày chạy: 01/12/2026 · Engine: `risk-engine-v3` (v3 chỉ đổi `MANY_SESSIONS` 30 → 20; locked test giống v2, dev recall 94,11%). Trên tập blind độc lập (kịch bản soạn không xem luật), engine hỏi 93,5% episode tấn công nhưng cũng 80,5% episode lành tính khó. Kiểm tra độ bền, tập blind và lý do các số 100% là overfit theo kịch bản ở [REPORT-BENCHMARK-2026-12-01.md](REPORT-BENCHMARK-2026-12-01.md#cập-nhật-engine-v3-và-kiểm-tra-độ-bền).

## Đã làm

- Tạo benchmark red-team 10.000 episode với seed cố định, gồm 25 nhóm attack, 21 nhóm benign và chia development / validation / locked test theo scenario family.
- Hiệu chỉnh rule để giảm cảnh báo chỉ do đổi mật khẩu, tăng trọng số cho nhiều phiên đồng thời (v3 hạ lại còn 20 điểm vì khách mở 3 phiên bị hỏi OTP ở mọi lệnh) và phát hiện khoản chuyển lệch mạnh so với lịch sử riêng của tài khoản.
- Sửa sinh telemetry để chỉ báo sai lệch khi kịch bản có số đo client được khai báo tường minh.
- Thêm cảnh báo tiếng Việt ở giao diện chuyển tiền cho step-up, verify, hold và block. Nội dung báo rõ giao dịch đã chạy chưa và số dư có thay đổi không; không lộ điểm số hay mã rule nội bộ.
- Giữ nguyên kiểm thử Worker riêng cho takeover, giao dịch bình thường, retry idempotent và confirm đồng thời.

## Kết quả benchmark

Locked test đầy đủ có 1.739 episode. Accuracy 74,99%, precision 100%, recall 49,94%, F1 66,62%, FPR 0%. Trong phạm vi episode fraud-detection đã định nghĩa (1.086 episode thuộc 5 family), các chỉ số episode là 100%; phạm vi này loại 217 ca API-integrity và 436 ca matched attack/benign có facts/features giống hệt nhau. Không dùng con số 100% này làm điểm tổng thể. Trên cùng generator, engine v1 cũng cho locked test giống hệt; mức giảm báo nhầm so với lần chạy v1 cũ đến từ việc sửa generator, còn trọng số v2 chỉ cải thiện các family development đã dùng để hiệu chỉnh.

Ở mức transaction, recall là 37,48% trên toàn locked test và 50% trên fraud-detection scope. Các snapshot trước lúc có đủ bằng chứng vẫn được gắn nhãn attack theo episode; đây là giới hạn phát hiện sớm cần cải thiện. Chi tiết confusion matrix, từng family, độ trễ, API integration và giới hạn nằm trong [báo cáo benchmark chi tiết](REPORT-BENCHMARK-2026-12-01.md) và [báo cáo do runner sinh](evaluation/results/benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.md).

## Demo cảnh báo khách hàng

Luồng takeover thực tế trong UI sandbox chặn lệnh chuyển 18.810.000₫; số dư giữ ở 19.800.000₫. Ảnh và `demo-evidence.json` được lưu trong [thư mục demo](evaluation/results/live-demo-optimized-20261201/account-takeover-v2/). Demo chỉ dùng dữ liệu giả, SQLite trong bộ nhớ và loopback.

## Lệnh chạy

```bash
npm run build
npm run redteam:batch -- --episodes 10000 --seed 20261201
npm run benchmark:redteam -- --episodes 10000 --seed 20261201 --api-integration --output-dir evaluation/results/benchmark-optimized-20261201
BROWSER_PATH=/usr/bin/chromium npm run demo:redteam -- --scenario account-takeover --headed --pause-ms 250 --output-dir evaluation/results/live-demo-optimized-20261201/account-takeover-v2
```

Benchmark sinh JSON, CSV và Markdown. Demo lưu ảnh giao diện khách hàng/chuyên viên cùng kết quả quan sát trong `demo-evidence.json`.

## Giới hạn

Engine là rule-based với trọng số đặt tay, chưa được huấn luyện trên dữ liệu gian lận thật. Kết quả >95% chỉ đúng với episode-level fraud-detection scope của bộ scenario tổng hợp này; full suite và transaction-level vẫn dưới 95%. Chưa thể suy ra hiệu quả thực tế hoặc tỷ lệ false positive của ngân hàng.

Các kiểm tra đã chạy qua gồm build, risk engine, benchmark 10.000 episode, Worker integration 4/4, smoke suites, API/UI regressions, Chromium P2 UI, Android QA, HTTP checks và kiểm tra deterministic của generator. Danh sách/lệnh cụ thể ở [báo cáo benchmark](REPORT-BENCHMARK-2026-12-01.md).
