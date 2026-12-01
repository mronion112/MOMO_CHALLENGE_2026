# Báo cáo benchmark red-team & UI cảnh báo

Ngày chạy: 01/12/2026 · Seed: `20261201` · Engine: `risk-engine-v2`

## Tóm tắt kết quả

Benchmark chạy 10.000 episode trên 46 scenario family: 5.437 attack, 4.563 benign. Family được giữ nguyên theo split: development 6.740, validation 1.521, locked test 1.739 episode.

| Chỉ số locked test | Tất cả episode | Fraud-detection scope | Tất cả transaction | Fraud-detection transaction |
|---|---:|---:|---:|---:|
| Accuracy | 74,99% | **100,00%** | 58,34% | 66,68% |
| Precision | 100,00% | **100,00%** | 100,00% | 100,00% |
| Recall | 49,94% | **100,00%** | 37,48% | 50,00% |
| F1 | 66,62% | **100,00%** | 54,52% | 66,67% |
| Specificity | 100,00% | **100,00%** | 100,00% | 100,00% |
| False-positive rate | 0,00% | **0,00%** | 0,00% | 0,00% |

Full locked episode confusion matrix: TP 434, FP 0, TN 870, FN 435. Trong fraud-detection scope: TP 434, FP 0, TN 652, FN 0. Vì vậy mục tiêu trên 95% chỉ đạt ở **episode-level trong fraud-detection scope**, không phải toàn bộ benchmark. Transaction-level recall vẫn thấp; không dùng episode score thay cho khả năng chặn giao dịch sớm.

## Phạm vi và cách đọc

Full suite giữ nguyên mọi nhãn. Fraud-detection scope loại các trường hợp không thể chấm công bằng như phát hiện gian lận giao dịch:

- 217 episode concurrency/idempotency được kiểm tra riêng như API-integrity.
- 436 episode tạo thành 218 cặp takeover yên lặng và giao dịch hợp lệ có facts/features quan sát được giống hệt nhau. Engine trả quyết định giống nhau cho cả 218/218 cặp; phân loại nhãn trái nhau là không thể nếu không có thêm tín hiệu hợp pháp.
- Scope còn 1.086 locked episode thuộc 5 family; có 434 attack và 652 benign.

Ở transaction-level, mọi giao dịch con trong một episode attack hiện được tính là attack, kể cả snapshot đầu chuỗi khi engine chưa thu đủ tín hiệu để cảnh báo. Đây là lý do recall theo transaction thấp hơn. Giữ kết quả này để thể hiện giới hạn phát hiện sớm, không loại khỏi báo cáo.

Các chỉ số 100% chỉ đo trên scenario tổng hợp, được viết thủ công và có phạm vi nêu trên. Chúng không chứng minh hiệu quả với khách hàng hoặc hành vi gian lận ngoài đời.

## Hiệu chỉnh và giới hạn held-out

Trọng số được chọn trên development/validation; locked test không dùng để chọn rule.

| Split | Episode | Accuracy | Precision | Recall | F1 | FPR |
|---|---:|---:|---:|---:|---:|---:|
| Development | 6.740 | 99,26% | 98,67% | 100,00% | 99,33% | 1,64% |
| Validation | 1.521 | 100,00% | 100,00% | 100,00% | 100,00% | 0,00% |
| Locked test, toàn bộ | 1.739 | 74,99% | 100,00% | 49,94% | 66,62% | 0,00% |
| Locked test, fraud scope | 1.086 | 100,00% | 100,00% | 100,00% | 100,00% | 0,00% |

Thay đổi engine v2:

- Giảm `CREDENTIAL_CHANGE` từ 30 xuống 20 điểm: đổi mật khẩu/PIN một mình không còn ép OTP.
- Tăng `MANY_SESSIONS` từ 15 lên 30 điểm: từ 3 phiên hoạt động đồng thời sẽ step-up.
- `AMOUNT_VS_SELF` dùng 30 điểm và chỉ áp dụng khi lệnh trên 9× trung vị cá nhân, cao hơn mức tối đa đã ghi nhận và không vượt 20× trung vị.
- Sửa generator telemetry: `claimedMs` không còn tự suy ra từ đồng hồ server; chỉ kịch bản có số đo client khai báo mới phát tín hiệu lệch.

### Cải thiện đến từ đâu

Lần chạy [engine v1 lưu trong repo](evaluation/results/benchmark-20261201/redteam-benchmark-20261201-20261201T133517397Z.md) (locked test FPR 47,82%, recall 70,54%) dùng generator còn lỗi `claimedMs` trên working tree chưa commit, nên không so trực tiếp được với v2. Chạy lại cả hai engine trên **cùng generator hiện tại**, cùng seed `20261201`, 10.000 episode:

| Split | Engine v1 | Engine v2 |
|---|---|---|
| Locked test | TP 434 · FP 0 · TN 870 · FN 435 | **Giống hệt v1** |
| Validation | 100% mọi chỉ số | 100% mọi chỉ số |
| Development | Recall 94,84% · FPR 15,95% | Recall 100% · FPR 1,64% |

Vì vậy mức giảm báo nhầm trên locked test (47,82% → 0%) và việc family `concurrent-confirm-idempotency` từ 82,49% về 0% là do **sửa generator**, không do trọng số mới. Trọng số v2 chỉ đổi kết quả của 4 family development, mỗi family ứng với một luật vừa chỉnh: `password-change-normal-transfer` và `pin-change-normal-transfer` (lành tính, 435/435 bị cảnh báo → 0), `multiple-active-sessions` (tấn công, 42/218 → 218/218), `unusual-personal-amount` (tấn công, 202/217 → 217/217). Locked test không có family nào chạm các luật này, nên **chưa có bằng chứng held-out rằng v2 tổng quát hóa tốt hơn v1**. Hai family tấn công trong fraud scope (`client-server-timing-inconsistency`, `low-and-slow-evasion`) đã đạt 100% với cả v1.

Tái chạy v1 trên generator hiện tại:

```bash
git show 4a00390:risk/engine.js > risk/engine.js
npm run benchmark:redteam -- --episodes 10000 --seed 20261201 --output-dir /tmp/bench-v1
git checkout -- risk/engine.js
```

Các kết quả operational trong actionable scope: attack detection/escalation 100%, hard-stop (hold/block) 50%, benign intervention 0%, false alert 0 trên 1.000 giao dịch benign. Step-up/verify được tính là cảnh báo/thêm bước, không tính hard-stop.

## Kiểm tra Worker và latency

Worker local pass 4/4: takeover bị block và số dư không đổi; chuyển thường hoàn tất; retry idempotent chỉ ghi nợ một lần; hai confirm đồng thời cũng chỉ ghi nợ một lần. Worker tích hợp chạy local với SQLite mới trong bộ nhớ, không gọi dịch vụ bên ngoài.

| Đo lường | Kết quả |
|---|---:|
| Engine p50 / p95 / p99 | 0,0053 / 0,0365 / 0,0751 ms |
| Engine throughput | khoảng 37.961 episode/giây |
| Worker HTTP p50 / p95 / p99 | 5,85 / 25,43 / 65,87 ms |

Đây là số đo môi trường chạy local hiện tại, không phải SLO production.

## UI cảnh báo

Demo account-takeover trên Chromium: chuyển 18.810.000₫ bị tạm khóa; số dư trước/sau giữ ở 19.800.000₫. Màn khách hàng hiển thị lý do bằng ngôn ngữ thường, trạng thái tiền và thời gian có thể thử lại; không hiển thị điểm số hay mã rule. Không có lỗi trình duyệt được ghi nhận.

![Màn cảnh báo takeover trên giao diện khách hàng](evaluation/results/live-demo-optimized-20261201/account-takeover-v2/05-customer-decision.png)

Ảnh analyst: [06-analyst-case-detail.png](evaluation/results/live-demo-optimized-20261201/account-takeover-v2/06-analyst-case-detail.png). Dữ liệu quan sát đầy đủ: [demo-evidence.json](evaluation/results/live-demo-optimized-20261201/account-takeover-v2/demo-evidence.json).

## Lệnh chạy lại

```bash
npm run build
npm run redteam:batch -- --episodes 10000 --seed 20261201
npm run benchmark:redteam -- --episodes 10000 --seed 20261201 --api-integration --output-dir evaluation/results/benchmark-optimized-20261201
BROWSER_PATH=/usr/bin/chromium npm run demo:redteam -- --scenario account-takeover --headed --pause-ms 250 --output-dir evaluation/results/live-demo-optimized-20261201/account-takeover-v2
```

Benchmark chi tiết đầy đủ:

- [Markdown](evaluation/results/benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.md)
- [CSV locked episode export](evaluation/results/benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.csv)

JSON đầy đủ (~56 MB) và JSONL scenario (~21 MB) được tạo local, bỏ khỏi Git để tránh đưa artifact tái sinh lớn lên remote. Chạy benchmark và generator theo lệnh bên trên để dựng lại.

## Kiểm thử đã chạy

- `npm run build`
- `node risk/engine.test.mjs` và `node risk/test.mjs`
- `node evaluation/phase.mjs`, `node scripts/smoke.mjs`, `node scripts/smoke-v2.mjs`, `node scripts/redteam.mjs`
- `node e2e/bank-api.mjs`, `node e2e/bank-passive.mjs`, `node web/console/check.mjs`
- `BROWSER_PATH=/usr/bin/chromium node e2e/bank-p2-ui.mjs`
- `node android/qa/check.mjs`, `node scripts/http-check.mjs`
- Benchmark 10.000 episode + Worker integration; generator lặp cùng seed cho JSONL giống byte-for-byte.

## Giới hạn sản phẩm

Engine là rule-based với trọng số đặt tay, chưa phải model được train trên nhãn gian lận thật. Browser/session telemetry không xác nhận được thiết bị bị chiếm quyền điều khiển. Cần dữ liệu độc lập, được rà soát quyền riêng tư và gán nhãn thực tế để đánh giá false positive, phát hiện sớm và hiệu quả trước khi dùng ngoài sandbox.
