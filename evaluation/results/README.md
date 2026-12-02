# Index kết quả benchmark

## Bản chuẩn để báo cáo hiện tại

Dùng bộ artifact sinh lúc `2026-12-01T16:39:46Z`, seed `20261201`, engine `risk-engine-v3`, revision `9bd61f7` (working tree clean):

- [Markdown đầy đủ](benchmark-v3-20261201/redteam-benchmark-20261201-20261201T163946132Z.md)
- Độ bền theo seed, cường độ, thời gian, thiết bị và số phiên: `npm run benchmark:robustness`, kết quả trong mục "Cập nhật engine v3" của [báo cáo](../../REPORT-BENCHMARK-2026-12-01.md). CSV của lần chạy v3 tái sinh bằng lệnh benchmark, không lưu trên Git.

Không trích các số 100% như hiệu quả tổng quát: chúng là độ phủ luật trên kịch bản tổng hợp (xem mục "Vì sao các số 100% là overfit theo kịch bản").

Tập blind độc lập (16 family soạn không xem luật, chạy một lần trên v3): episode recall 93,5%, FPR 80,5% trên ca lành tính khó; mức giao dịch 66,8% tấn công và 49,2% lành tính bị hỏi. Chi tiết ở mục "Tập blind độc lập" của báo cáo; tái chạy bằng `npm run benchmark:robustness`.

## Bản v2 trước đó

Sinh lúc `2026-12-01T14:37:41Z`, engine `risk-engine-v2`, revision `d3d7be7`:

- [Markdown đầy đủ](benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.md)
- [CSV episode](benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.csv)

JSON chứa mọi split và quyết định từng episode (~56 MB) được tạo local, bỏ khỏi Git bằng `.gitignore` và có thể tái sinh bằng lệnh benchmark. JSONL 10.000 scenario (~21 MB) cũng được tái sinh; report và CSV là artifact nhẹ được lưu trên GitHub.
- [Báo cáo tiếng Việt cho team](../../REPORT-BENCHMARK-2026-12-01.md)

Kết quả để trích dẫn (giống nhau ở v2 và v3): toàn bộ locked test đạt accuracy 74,99%, recall 49,94%, F1 66,62%. Fraud-detection episode scope đạt 100% trên 1.086 episode; scope này loại 217 API-integrity case và 436 case thuộc các cặp matched không phân biệt được từ đầu vào quan sát. Transaction-level recall của toàn bộ test là 37,48%; của scope là 50%. Luôn ghi rõ phạm vi khi trích dẫn số 100%.

## Các lần chạy trước

- [Benchmark engine v1](benchmark-20261201/redteam-benchmark-20261201-20261201T133517397Z.md): baseline trước tối ưu, giữ để so sánh lịch sử. Lần chạy này dùng generator còn lỗi `claimedMs`, nên không so trực tiếp với v2; trên cùng generator hiện tại, v1 và v2 cho locked test giống hệt nhau (xem mục "Cải thiện đến từ đâu" trong [báo cáo](../../REPORT-BENCHMARK-2026-12-01.md)).
- [Benchmark engine v2 lần chạy trước](benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T135946319Z.md): kết quả phân loại giống bản chuẩn; thời gian chạy/latency khác do đo ở lần chạy khác.
- [Benchmark engine v2 lần chạy 14:06 UTC](benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T140612243Z.md): chỉ số phân loại giống bản chuẩn; latency là phép đo riêng.
- [Benchmark engine v2 lần chạy 14:26 UTC](benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T142639466Z.md): chỉ số phân loại giống bản chuẩn; latency là phép đo riêng.

Các file JSON/CSV/Markdown cũ được giữ nguyên làm bằng chứng từng lần chạy. Không dùng chúng thay cho artifact bản chuẩn phía trên.
