# Red-team benchmark và demo giao diện

Kết quả chuẩn mới nhất: [index artifact](results/README.md) và [báo cáo chi tiết](results/benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.md). Các kết quả trước được giữ để so sánh lịch sử; không lấy số của engine v1 làm hiện trạng.

## Ranh giới chạy

Generator và engine benchmark chạy offline, không gọi ngân hàng, deployment, API bên thứ ba hoặc tài khoản thật. API integration dựng Worker từ dist/server/index.js, bind HTTP loopback 127.0.0.1 trên cổng ngẫu nhiên, và dùng localDb() với SQLite trong bộ nhớ. Đồng hồ được dịch tiến trong tiến trình kiểm thử rồi khôi phục trong finally; đóng phiên sẽ đóng DB. Demo headed dùng cùng ranh giới, một DB mới cho mỗi lần chạy và một hồ sơ trình duyệt riêng trong thư mục tạm.

API setup chỉ tạo người dùng/người nhận giả và lịch sử ban đầu. Chuyển tiền thử và đăng nhập/duyệt ca được thao tác qua các trang /bank.html và /console.html bằng CDP với sự kiện chuột/bàn phím. Script không gửi request tới remote origin. Mọi số dư, OTP và tiền chuyển đều là mô phỏng.

## Scenario và dữ liệu

evaluation/generators/scenarios.mjs chứa 25 family tấn công và 21 family hợp lệ. Mỗi episode có một hoặc nhiều snapshot, số tiền VND nguyên, thời điểm tương đối, facts máy chủ mô phỏng, và features đo thao tác. Hai family quiet-ato-matched và legitimate-identical-observables tạo cùng facts/features theo từng seed và variant; kiểm tra generator sẽ dừng nếu chúng khác nhau.

Attack families: rapid-bursts, patient-automation, irregular-automation, single-balance-depletion, same-beneficiary-splitting, multi-beneficiary-splitting, near-threshold-repetition, high-frequency-low-value, unfamiliar-device-ato, password-change-followed-by-transfer, pin-change-followed-by-transfer, new-device-new-beneficiary, multiple-active-sessions, unusual-personal-amount, inbound-then-outbound, new-beneficiary-fan-in, sender-fan-out, independently-reported-beneficiary, recent-loan-cashout, repeat-after-warning, client-telemetry-manipulation, client-server-timing-inconsistency, concurrent-confirm-idempotency, quiet-ato-matched, low-and-slow-evasion.

Benign families: regular-saved-beneficiary, legitimate-first-transfer, tuition-invoice-lookup, large-established-payment, legitimate-new-device, password-change-normal-transfer, pin-change-normal-transfer, slow-manual-review, keyboard-only, paste-based-entry, accessibility-pauses, frequent-known-small-transfers, utility-bill-payment, ordinary-incoming-funds, network-retry, measurement-declined, long-legitimate-review, young-account-ordinary-transfer, irregular-human-intervals, several-legitimate-beneficiaries, legitimate-identical-observables.

Scenario, label, split, population IDs, and future evaluation outcomes are separate metadata. benchmark-redteam.mjs only passes snapshot.facts and snapshot.features to evaluateRisk(). Scenario families are grouped wholly into development, validation, or locked-test; transaction rows from an episode remain together and synthetic user pools include their split. The family counts are discrete, so the realized split is reported in each result instead of being described as exactly 70/15/15. In the recorded 10,000-episode run, 31/46 families (67.4%) were development, 7/46 (15.2%) validation, and 8/46 (17.4%) locked test. The current hand calibration uses development and validation only; the locked test is never used to select weights, and the runner does not automatically choose weights.

Client measurements and simulated telemetry are untrusted supplementary evidence; all attack context is explicitly synthetic. This does not detect actual operating-system remote-control software. Attack labels are intentionally not joined to the Risk Engine input.

## Commands

    node scripts/redteam-batch.mjs --episodes 10000 --seed 20261201
    node scripts/benchmark-redteam.mjs --episodes 10000 --seed 20261201
    node scripts/benchmark-redteam.mjs --episodes 10000 --seed 20261201 --api-integration
    BROWSER_PATH=/path/to/chromium node e2e/redteam-live-demo.mjs --scenario account-takeover --headed --keep-open
    node e2e/redteam-live-demo.mjs --scenario benign --headed
    node e2e/redteam-live-demo.mjs --scenario false-positive --headed --invoice-pause-ms 5000

Generator and benchmark options include --family, --users, --beneficiaries, --intensity, --time-scale, --device-state scenario|trusted|unfamiliar, and --session-state scenario|single|multiple. The headed demo accepts --pause-ms, --invoice-pause-ms, --output-dir, --headless, and BROWSER_PATH.

## Measurements and meaning

Classification is reported at episode and transaction level: confusion matrix, accuracy, precision, recall, F1, specificity, balanced accuracy, MCC, ROC-AUC, PR-AUC, FPR and FNR. The locked-test report also has per-family metrics and projected precision at 1%, 5%, 10% and 50% attack prevalence. Prevalence is a scenario assumption, not a real fraud estimate.

Operational reporting separates all five actions. continue is completion in the offline episode simulator; step_up and verify count as escalation/detection but not hard stops; hold and block count as hard stops, and block maps to an account restriction in the current API. Reports include false interventions, benign prompts, completed transfers and simulated VND before containment, remaining balance at containment, simulated detection delay, engine latency/throughput and, when requested, actual Worker HTTP latency.

The comparison runner scores the context-only baseline, the existing behavior policy, and the combined active risk engine against identical locked-test snapshots. It shows changes relative to the behavior policy and cases with insufficient behavior coverage. Comparisons are descriptive; no candidate silently rewrites stored decisions.

## Results

Recorded optimized run, seed `20261201`: 10,000 episodes (5,437 attack / 4,563 benign) across 46 families. The locked family test has 1,739 episodes (869 attack / 870 benign). Rule tuning and the telemetry correction used development/validation only. Full-suite locked results are 74.99% episode accuracy, 49.94% recall, 66.62% F1, 100% precision, and 0% FPR. At transaction level, accuracy is 58.34%, recall 37.48%, and F1 54.52% because earlier snapshots in attack episodes are labeled as attacks before enough evidence is available to escalate.

The benchmark separately shows a fraud-detection scope comprising 1,086 locked episodes across 5 scenario families. It excludes 217 API-integrity episodes and 436 matched attack/benign episodes whose observable inputs are intentionally identical. On this scope episode metrics are 100% accuracy, precision, recall, F1, and specificity (TP 434, FP 0, TN 652, FN 0). These figures describe hand-authored synthetic cases only. Transaction-level metrics on the same scope remain lower: 66.68% accuracy, 50% recall, and 66.67% F1. Do not present the 100% episode result as an overall or production score.

Engine v2 lowers credential-change-alone weight to 20, raises multiple-session evidence to 30, and requires a personal amount anomaly over 9× median and above the recorded maximum before the 30-point rule applies. Telemetry mismatch evidence now uses explicit claimed timing instead of deriving it from unrelated server timestamps. Development episode metrics are 99.26% accuracy, 98.67% precision, 100% recall, 99.33% F1, and 1.64% FPR; validation episode metrics are 100% across those measures. The locked results above remain the held-out score.

The customer transfer UI now displays a plain-language warning for step-up, verify, hold, or block decisions. It explains whether the transfer ran and whether the balance changed, without exposing internal scores or rule codes. The latest takeover warning screenshot is [here](results/live-demo-optimized-20261201/account-takeover-v2/05-customer-decision.png); full evidence is [here](results/live-demo-optimized-20261201/account-takeover-v2/demo-evidence.json).

The separate local Worker checks passed 4/4: takeover was blocked with unchanged balance; an ordinary transfer completed; an idempotent retry wrote one debit; and concurrent confirms wrote one debit. The [detailed generated benchmark report](results/benchmark-optimized-20261201/redteam-benchmark-20261201-20261201T143740672Z.md) includes per-family and transaction-level results, operation metrics, and Worker latencies. A shorter presentation-ready report is [REPORT-BENCHMARK-2026-12-01.md](../REPORT-BENCHMARK-2026-12-01.md).

Every benchmark run writes:

- redteam-benchmark-<seed>-<timestamp>.json: configuration, code revision, versions, all split summaries, episode decisions and optional Worker cases.
- .csv: episode-level export.
- .md: readable locked-test results and limitations.

node scripts/redteam-batch.mjs separately writes deterministic scenario JSONL plus a generation manifest. UI runs store screenshots and actual observed customer/analyst text under evaluation/results/live-demo/<scenario>-<timestamp>/. Timing values and run timestamps naturally vary; scenario snapshots are deterministic for a fixed seed and configuration.

The target above 95% is reached only for episode classification on the explicitly defined fraud-detection scope. Full locked-suite metrics and transaction-level recall remain below 95%. Synthetic hand-authored scenarios cannot establish real-world detection quality or customer false-positive rates.

## Known limits

- Current risk/engine.js is an explainable point score with hand-set weights and thresholds, not a model trained on labeled fraud. risk/index.js has a small illustrative behavior reference set.
- The large benchmark evaluates individual synthetic snapshots/episodes; it does not create 10,000 persistent database accounts or replay every sequence through HTTP. API integrity controls (concurrency and idempotency) are therefore measured in separate, low-volume local Worker cases.
- Scenario families are held out as groups, but the families themselves are hand-designed and limited. A family-level held-out result still does not represent independent real customers or previously observed adversary behavior.
- Matched attack/benign snapshots are unidentifiable by construction. They must produce the same action until new legitimate information appears.
- verify asks the person a question and is not containment. In the sandbox OTP is visible to the user; step_up is not a strong barrier against a compromised authenticated session.
- Browser and session features cannot prove actual device compromise. Production-grade remote-control detection requires platform signals not available to this web sandbox.
- Real-world calibration requires privacy-reviewed, independently labeled fraud and benign transaction data, representative customer/account grouping, prevalence measurement, operational costs, and prospective validation.
