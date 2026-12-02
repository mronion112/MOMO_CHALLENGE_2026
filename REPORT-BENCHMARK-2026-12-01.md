# Báo cáo benchmark red-team & UI cảnh báo

Ngày chạy: 01/12/2026 · Seed: `20261201` · Engine chuẩn: `risk-engine-v3` (revision `9bd61f7`). Các mục từ "Tóm tắt kết quả" trở xuống ghi lần chạy `risk-engine-v2` và giữ làm lịch sử.

## Cập nhật engine v3 và kiểm tra độ bền

Thay đổi duy nhất so với v2: `MANY_SESSIONS` giảm từ 30 xuống 20 điểm. Với v2, khách đăng nhập trên điện thoại, laptop và một tab ẩn danh bị đòi OTP ở **mọi** lệnh chuyển; nay số phiên chỉ cộng thêm khi có tín hiệu chiếm tài khoản khác. [Báo cáo runner v3](evaluation/results/benchmark-v3-20261201/redteam-benchmark-20261201-20261201T163946132Z.md)

| Split (episode) | v2 | v3 |
|---|---|---|
| Development | Recall 100% · FPR 1,64% | Recall **94,11%** · FPR 1,64% |
| Validation | 100% mọi chỉ số | 100% mọi chỉ số |
| Locked test, toàn bộ | TP 434 · FP 0 · TN 870 · FN 435 | Giống v2 |
| Locked test, fraud scope | 100% | Giống v2 |

Recall dev giảm vì family `multiple-active-sessions` chỉ có tín hiệu số phiên, nên không còn bị hỏi. Đây là đánh đổi có chủ đích. Worker integration vẫn 4/4.

### Độ bền khi đổi điều kiện kịch bản

`npm run benchmark:robustness` chạy lại cùng engine dưới điều kiện khác (10.000 episode mỗi dòng, chỉ fraud-detection scope):

| Điều kiện | v2: dev recall / dev FPR / locked FPR | v3: dev recall / dev FPR / locked FPR | Family bị phá (v3) |
|---|---|---|---|
| Mặc định, seed 1, seed 777 | 100% / 1,6–2,1% / 0% | 94,1% / 1,6–2,1% / 0% | – |
| Tấn công nhỏ và chậm hơn (×0,5) | 88,6% / 1,6% / 0% | 82,7% / 1,6% / 0% | `irregular-automation` bỏ sót 100%, `inbound-then-outbound` 93,6%, `recent-loan-cashout` 54,8% |
| Thời gian giãn ×3 | 94,1% / 15,9% / 0% | 89,2% / 15,9% / 0% | `long-legitimate-review` báo nhầm 100%, `accessibility-pauses` 90,8% |
| Mọi giao dịch từ thiết bị quen | 76,5% / 1,6% / 0% | 70,6% / 1,6% / 0% | 4 family chiếm tài khoản bỏ sót 100% |
| Mọi giao dịch từ thiết bị lạ | 100% / 64,3% / 0% | 100% / 64,3% / 0% | 10 family lành tính báo nhầm 100% |
| Mọi khách có 3 phiên đăng nhập | 100% / **100%** / **100%** | 94,1% / **23,1%** / **0%** | Đổi mật khẩu/PIN rồi chuyển, máy mới hợp lệ |

Biên điểm: với v2, 9,3% episode có điểm cao nhất cách ngưỡng `step_up` (30) dưới 10 điểm; với v3 là 7,0%.

### Vì sao các số 100% là overfit theo kịch bản

- **Mỗi family hoặc bị phát hiện 100%, hoặc 0%.** Không family nào nằm giữa, vì khoảng giá trị của generator nằm gọn một phía ngưỡng (ví dụ `cadenceCv: 0.015` với ngưỡng 0,05; `msDraftToConfirm` 150–350 ms với ngưỡng 400 ms).
- **13 trên 32 luật của bảng điểm chỉ do đúng một family kích hoạt**, như `MANY_SESSIONS`, `SPEED_SCRIPTED`, `LOAN_THEN_OUT`, `PAYEE_FAN_IN`. Family và luật được viết cho nhau; điểm 100% đo độ phủ của luật trên kịch bản, không đo khả năng tổng quát.
- **Trọng số sát ngưỡng:** `low-and-slow-evasion` và `unusual-personal-amount` được hỏi ở đúng 30–35 điểm; đổi mật khẩu/PIN rồi chuyển bình thường ở đúng 20, máy mới hợp lệ ở 25. Đổi 5–10 điểm là kết quả lật.
- **Locked test mỏng:** fraud scope chỉ còn 2 family tấn công, cả hai đã đạt 100% với engine v1. Generator được sửa lỗi `claimedMs` sau khi đã thấy locked test báo nhầm 47,82%, nên split này không còn là hold-out nguyên vẹn. Validation đạt 100% với cả v1, v2 và v3, nên không giúp chọn engine.

Cách trích dẫn: dùng bảng độ bền, locked test toàn bộ (recall 49,94%) và tập blind bên dưới; chỉ gọi số 100% là "độ phủ luật trên kịch bản tổng hợp".

### Tập blind độc lập (02/12)

16 family trong [evaluation/generators/blind-families.mjs](evaluation/generators/blind-families.mjs) do lane Codex business-02 soạn từ mô tả kiểu lừa đảo và hành vi khách hàng thông thường. Lane chỉ được cho danh sách trường dữ liệu, bị cấm mở luật, trọng số, kịch bản cũ, báo cáo và kết quả; log của lane cho thấy nó chỉ chạy một lệnh kiểm tra `AGENTS.md` và một lệnh tự kiểm tra tính nhất quán dữ liệu. Tập này nằm ngoài `all`, chạy bằng `--family blind` và xuất hiện ở cuối `npm run benchmark:robustness`. Kết quả dưới đây là lần chạy duy nhất trên `risk-engine-v3`; **engine không được chỉnh sau khi xem kết quả này**.

| Mức | Tấn công bị hỏi hoặc dừng | Lành tính bị hỏi hoặc dừng |
|---|---:|---:|
| Episode (10.000 episode, 16 family) | 93,5% | **80,5%** |
| Giao dịch | 66,8% | **49,2%** |

Precision episode 53,7%; chỉ 1,9% episode cách ngưỡng dưới 10 điểm, nên kết quả không phụ thuộc vào việc chỉnh nhẹ trọng số.

| Family | Nhãn | Episode bị hỏi hoặc dừng | Luật thường gặp nhất khi bị hỏi |
|---|---|---:|---|
| `blind-sim-otp-takeover` | tấn công | 100% | `NEW_CLIENT_NEW_PAYEE`, `NEW_CLIENT` |
| `blind-scripted-micro-probes` | tấn công | 100% | `FAN_OUT`, `TELEMETRY_MISMATCH` |
| `blind-coerced-loan-cashout` | tấn công | 97,3% | `CONTEXT_OR_BEHAVIOR` |
| `blind-official-safe-account` | tấn công | 96,5% | `CONTEXT_OR_BEHAVIOR` |
| `blind-remote-support-control` | tấn công | 96,3% | `CONTEXT_OR_BEHAVIOR` |
| `blind-mule-forwarding-chain` | tấn công | 92,6% | `CONTEXT_OR_BEHAVIOR`, `PAYEE_REPORTED_MANY` |
| `blind-loved-one-emergency` | tấn công | 89,8% | `CONTEXT_OR_BEHAVIOR` |
| `blind-task-profit-reinvestment` | tấn công | 75,7% | `CONTEXT_OR_BEHAVIOR` |
| `blind-first-rent-or-tuition` | lành tính | 100% | `CONTEXT_OR_BEHAVIOR`, `AMOUNT_VS_SELF_HIGH` |
| `blind-shop-supplier-round` | lành tính | 99,7% | `CONTEXT_OR_BEHAVIOR` |
| `blind-tet-family-gifts` | lành tính | 99,7% | `FAN_OUT`, `VELOCITY_HOUR`, `STRUCTURING_SPLIT` |
| `blind-salary-day-payroll` | lành tính | 99,2% | `CONTEXT_OR_BEHAVIOR`, `VELOCITY_HOUR` |
| `blind-replacement-phone` | lành tính | 80,6% | `NEW_CLIENT` |
| `blind-breach-notice-password-change` | lành tính | 71,7% | `CONTEXT_OR_BEHAVIOR`, `NEW_CLIENT` |
| `blind-legitimate-loan-purchase` | lành tính | 47,4% | `CONTEXT_OR_BEHAVIOR`, `AMOUNT_VS_SELF_HIGH` |
| `blind-assisted-accessible-payment` | lành tính | 45,9% | `CONTEXT_OR_BEHAVIOR`, `DICTATED_PAYEE` |

Điều tập blind cho thấy:

- Khi kịch bản không được viết theo luật, engine **hỏi phần lớn mọi giao dịch lớn hoặc dồn dập**: tỷ lệ hỏi ở giao dịch tấn công (66,8%) chỉ cao hơn giao dịch lành tính (49,2%) khoảng 18 điểm phần trăm. Locked test báo FPR 0% vì các family lành tính ở đó được viết dưới ngưỡng.
- `CONTEXT_OR_BEHAVIOR` (trên 5 triệu cho người nhận mới, hoặc k-NN hành vi) bắn ở hầu hết lượt hỏi của cả hai nhãn. Lừa đảo dẫn dụ bị bắt chủ yếu vì số tiền lớn, và thanh toán lớn hợp lệ bị hỏi vì cùng lý do đó.
- `NEW_CLIENT` không tách được chiếm tài khoản với đổi điện thoại hợp lệ; `FAN_OUT`/`VELOCITY_HOUR`/`STRUCTURING_SPLIT` không tách được script dò tiền với trả lương hoặc lì xì Tết.

Giới hạn: tập blind cũng là dữ liệu tổng hợp do một mô hình soạn, và các family lành tính được chọn có chủ đích là ca dễ nhầm, nên 80,5% là tỷ lệ báo nhầm trên **ca khó**, không phải trên toàn bộ khách hàng. Tập này nay đã được xem; lần chỉnh engine tiếp theo cần một tập blind mới để đo lại.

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
npm run benchmark:redteam -- --episodes 10000 --seed 20261201 --api-integration --output-dir evaluation/results/benchmark-v3-20261201
npm run benchmark:robustness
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
