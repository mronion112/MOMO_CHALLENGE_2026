import { assess } from './index.js';

/*
 * Server-side risk engine for the sandbox bank.
 *
 * It scores FACTS THE SERVER OBSERVED ITSELF (ledger, sessions, audit trail, its own
 * clocks), so a scripted client cannot talk its way past it by sending friendly
 * telemetry. Client behaviour measurements only ever add evidence, through assess().
 *
 * Pure and synchronous: no I/O, no clock, no randomness. Same facts → same result.
 * Every point comes with a reason code, so an analyst can see why a transfer stopped.
 *
 * ponytail: expert scorecard with hand-set points, not a trained model. The points and
 * windows below are the calibration knobs; replace with fitted weights once labelled
 * sandbox attacks exist (see scripts/redteam.mjs for the scenarios they were set on).
 */
export const ENGINE_VERSION = 'risk-engine-v3';

const MIN = 60000;
const DAY = 86400000;
// Action ladder, strictest first. step_up = ask for the simulated OTP even when the
// plain rule would not; verify = TechIn Bank question; hold = stop for review, money stays;
// block = stop and restrict outgoing transfers for a cooling-off period.
export const LADDER = Object.freeze([[120, 'block'], [90, 'hold'], [60, 'verify'], [30, 'step_up'], [0, 'continue']]);

// null/undefined/NaN never satisfy a comparison: an unknown fact adds no points.
const num = Number.isFinite;
const ge = (value, limit) => num(value) && value >= limit;
const lt = (value, limit) => num(value) && value < limit;
const vnd = amount => new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';
const mins = ms => Math.max(1, Math.round(ms / MIN));

// [code, points, test, text]. Thresholds live here and nowhere else.
const RULES = [
  ['DRAIN_SINGLE', 25,
    f => ge(f.transfer.amount, 1000000) && ge(f.transfer.amount, 0.9 * f.transfer.balanceBefore),
    f => `Lệnh này rút ${Math.round(100 * f.transfer.amount / f.transfer.balanceBefore)}% số dư.`],
  ['DRAIN_BURST', 35,
    f => ge(f.velocity.out1h, 2) && ge(f.velocity.sumOut1h + f.transfer.amount, 0.9 * (f.velocity.sumOut1h + f.transfer.balanceBefore)),
    f => `Trong 1 giờ, ${f.velocity.out1h + 1} lệnh rút gần hết số dư đầu giờ.`],
  ['VELOCITY_HOUR', 25, f => ge(f.velocity.out1h, 5) && lt(f.velocity.out1h, 10),
    f => `Đã có ${f.velocity.out1h} lệnh chuyển đi trong 1 giờ.`],
  ['VELOCITY_HOUR_HIGH', 50, f => ge(f.velocity.out1h, 10),
    f => `Đã có ${f.velocity.out1h} lệnh chuyển đi trong 1 giờ.`],
  ['VELOCITY_DAY', 30, f => ge(f.velocity.out24h, 20),
    f => `Đã có ${f.velocity.out24h} lệnh chuyển đi trong 24 giờ.`],
  ['FAN_OUT', 30, f => f.payee.isNew === true && ge(f.velocity.newPayees24h, 3) && lt(f.velocity.newPayees24h, 6),
    f => `Người nhận mới thứ ${f.velocity.newPayees24h + 1} trong 24 giờ.`],
  ['FAN_OUT_HIGH', 60, f => f.payee.isNew === true && ge(f.velocity.newPayees24h, 6),
    f => `Người nhận mới thứ ${f.velocity.newPayees24h + 1} trong 24 giờ.`],
  ['STRUCTURING_NEAR_LIMIT', 35, f => ge(f.velocity.nearThreshold24h, 2),
    f => `${f.velocity.nearThreshold24h} lệnh trong 24 giờ nằm sát dưới một ngưỡng kiểm tra.`],
  // Same weight as the context rule: the slices add up to a transfer that would have been asked about.
  // Counted across ALL new payees, so spreading slices over several fresh accounts does not help,
  // and never for an established payee, so two payments to a long-known person stay quiet.
  ['STRUCTURING_SPLIT', 60,
    f => f.payee.isNew === true && lt(f.transfer.amount, 5000001) && ge(f.velocity.sumToNewPayees24h, 1) && ge(f.velocity.sumToNewPayees24h + f.transfer.amount, 5000001),
    f => `Tổng chuyển cho người nhận mới trong 24 giờ lên ${vnd(f.velocity.sumToNewPayees24h + f.transfer.amount)}, chia thành nhiều lệnh nhỏ.`],
  ['STRUCTURING_CONTINUED', 50,
    f => f.payee.isNew === true && lt(f.transfer.amount, 5000001) && ge(f.velocity.sumToNewPayees24h, 5000001),
    f => `Người nhận mới đã nhận ${vnd(f.velocity.sumToNewPayees24h)} trong 24 giờ qua nhiều lệnh nhỏ, và vẫn đang nhận thêm.`],
  ['PASS_THROUGH', 40,
    f => f.payee.isNew === true && lt(f.sender.msSinceInbound, 30 * MIN) && ge(f.transfer.amount, 0.8 * f.sender.lastInboundAmount) && ge(f.sender.lastInboundAmount, 1000000),
    f => `Tiền vừa nhận ${mins(f.sender.msSinceInbound)} phút trước được chuyển tiếp gần hết cho người nhận mới.`],
  // Crowd signal: other customers reported this account. One report is a hint, two are a pattern.
  ['PAYEE_REPORTED', 20, f => f.payee.reports === 1,
    () => 'Tài khoản nhận đã bị một khách hàng khác báo lừa đảo.'],
  ['PAYEE_REPORTED_MANY', 60, f => ge(f.payee.reports, 2),
    f => `Tài khoản nhận đã bị ${f.payee.reports} khách hàng khác báo lừa đảo.`],
  // A loan taken and sent straight on to someone new is how a taken-over or coached account is emptied twice.
  ['LOAN_THEN_OUT', 45,
    f => f.payee.isNew === true && lt(f.sender.msSinceLoan, 60 * MIN) && ge(f.sender.lastLoanAmount, 1) && ge(f.transfer.amount, 0.5 * f.sender.lastLoanAmount),
    f => `Khoản vay giải ngân ${mins(f.sender.msSinceLoan)} phút trước đang được chuyển cho người nhận mới.`],
  // The only client-side rule: it can add evidence but 20 points alone never changes an outcome.
  ['DICTATED_PAYEE', 20,
    f => f.payee.isNew === true && f.passive.payeePasted === 0 && ge(f.passive.payeePauseCount, 3),
    () => 'Số tài khoản người nhận mới được gõ ngắt quãng nhiều lần, giống khi đang nghe người khác đọc.'],
  ['PAYEE_FAN_IN', 40, f => ge(f.payee.distinctSenders24h, 5) && lt(f.payee.accountAgeMs, 7 * DAY),
    f => `Tài khoản nhận mới mở và đã nhận tiền từ ${f.payee.distinctSenders24h} người khác nhau trong 24 giờ.`],
  // A credential change is a supporting signal; by itself it should not force OTP.
  ['CREDENTIAL_CHANGE', 20,
    f => lt(f.session.msSincePasswordChange, 30 * MIN) || lt(f.session.msSincePinChange, 30 * MIN),
    () => 'Mật khẩu hoặc PIN vừa được đổi trong 30 phút qua.'],
  ['FAILED_LOGINS', 25, f => ge(f.session.failedLogins24h, 5),
    f => `${f.session.failedLogins24h} lần đăng nhập sai vào tài khoản này trong 24 giờ.`],
  ['PIN_RETRIES', 20, f => ge(f.transfer.pinFailures, 2),
    f => `Nhập sai PIN ${f.transfer.pinFailures} lần trước khi đúng.`],
  ['NEW_CLIENT', 25, f => f.session.newClient === true && ge(f.sender.completedCount, 1),
    () => 'Phiên đăng nhập từ trình duyệt hoặc mạng chưa từng thấy ở tài khoản này.'],
  ['NEW_CLIENT_NEW_PAYEE', 35, f => f.session.newClient === true && f.payee.isNew === true && ge(f.sender.completedCount, 1),
    () => 'Thiết bị lạ chuyển cho người nhận mới.'],
  // Supporting signal: a customer signed in on phone, laptop and a private tab is ordinary,
  // so three sessions alone must not force OTP on every transfer (v2 did, for 100% of them).
  ['MANY_SESSIONS', 20, f => ge(f.session.activeSessions, 3),
    f => `Tài khoản đang mở ${f.session.activeSessions} phiên cùng lúc.`],
  ['SPEED_FAST', 50, f => lt(f.transfer.msDraftToConfirm, 1500) && ge(f.transfer.msDraftToConfirm, 400),
    f => `Từ tạo lệnh tới xác nhận chỉ ${f.transfer.msDraftToConfirm} ms, nhanh hơn thao tác tay.`],
  ['SPEED_SCRIPTED', 100, f => lt(f.transfer.msDraftToConfirm, 400),
    f => `Từ tạo lệnh tới xác nhận chỉ ${f.transfer.msDraftToConfirm} ms: thao tác tự động.`],
  ['CADENCE_BURST', 40, f => lt(f.velocity.msSincePrevOut, 3000),
    f => `Cách lệnh trước ${f.velocity.msSincePrevOut} ms.`],
  ['CADENCE_REGULAR', 40, f => lt(f.velocity.cadenceCv, 0.05),
    () => 'Các lệnh gần đây cách nhau đều như máy.'],
  ['TELEMETRY_MISMATCH', 40, f => num(f.telemetry.claimedMs) && num(f.transfer.msDraftToConfirm) && f.telemetry.claimedMs > f.transfer.msDraftToConfirm + 2000,
    f => `Số đo thao tác gửi lên (${f.telemetry.claimedMs} ms) dài hơn thời gian máy chủ đo được (${f.transfer.msDraftToConfirm} ms).`],
  ['AMOUNT_VS_SELF', 30,
    f => f.payee.isNew === true && ge(f.sender.completedCount, 5) && f.transfer.amount > 9 * f.sender.medianAmount && f.transfer.amount > f.sender.maxAmount && f.transfer.amount <= 20 * f.sender.medianAmount,
    f => `Số tiền gấp ${Math.round(f.transfer.amount / f.sender.medianAmount)} lần mức thường chuyển của tài khoản này.`],
  ['AMOUNT_VS_SELF_HIGH', 35,
    f => f.payee.isNew === true && ge(f.sender.completedCount, 5) && f.transfer.amount > 20 * f.sender.medianAmount && f.transfer.amount > f.sender.maxAmount,
    f => `Số tiền gấp ${Math.round(f.transfer.amount / f.sender.medianAmount)} lần mức thường chuyển của tài khoản này.`],
  ['YOUNG_ACCOUNT_LARGE', 15, f => lt(f.sender.accountAgeMs, 10 * MIN) && ge(f.transfer.amount, 5000001),
    f => `Tài khoản mở ${mins(f.sender.accountAgeMs)} phút trước chuyển khoản lớn.`],
  // Escalates: answering the question or passing the OTP again and again must not stay at the same tier.
  ['REPEAT_ALERTS', 30, f => ge(f.velocity.alerts1h, 2) && lt(f.velocity.alerts1h, 4),
    f => `${f.velocity.alerts1h} lệnh của tài khoản này đã cần thêm bước, bị hỏi hoặc dừng trong 1 giờ qua.`],
  ['REPEAT_ALERTS_HIGH', 60, f => ge(f.velocity.alerts1h, 4),
    f => `${f.velocity.alerts1h} lệnh của tài khoản này đã cần thêm bước, bị hỏi hoặc dừng trong 1 giờ qua.`],
];
export const RULE_CODES = Object.freeze(RULES.map(rule => rule[0]));

const SECTIONS = ['transfer', 'payee', 'sender', 'velocity', 'session', 'telemetry', 'passive'];

/**
 * @param facts    { transfer, payee, sender, velocity, session, telemetry } — see PHAT-HIEN-BAT-THUONG.md mục 3.3.
 *                 transfer.amount is required; every other fact may be null (unknown).
 * @param features the four consented behaviour measurements or null, exactly as given to assess().
 * @returns { engineVersion, score, action, reasons:[{code,points,text}], behavior }
 *          behavior is the unchanged assess() result; its verify contributes 60 points.
 */
export function evaluateRisk(facts, features = null) {
  if (!facts || typeof facts !== 'object' || !facts.transfer || !Number.isSafeInteger(facts.transfer.amount) || facts.transfer.amount <= 0) {
    throw new TypeError('Invalid facts');
  }
  const f = Object.fromEntries(SECTIONS.map(name => [name, facts[name] && typeof facts[name] === 'object' ? facts[name] : {}]));
  // Passive in-app measurements arrive with the behaviour features; facts.passive (tests) wins if given.
  if (!facts.passive && features && features.passive && typeof features.passive === 'object') f.passive = features.passive;
  const amount = f.transfer.amount;
  const context = {
    newPayee: f.payee.isNew === true,
    amountBand: amount <= 500000 ? 'low' : amount <= 5000000 ? 'medium' : 'high',
    ...(f.payee.flagged === true ? { payeeFlagged: true } : {})
  };
  const behavior = assess(context, features, 'combined');
  const reasons = [];
  if (behavior.action === 'verify') {
    // Written for the sender to read first; assess() keeps its own analyst wording in behavior.reasons.
    reasons.push(f.payee.flagged === true
      ? { code: 'PAYEE_FLAGGED', points: 70, text: 'Tài khoản nhận nằm trong danh sách cảnh báo mô phỏng.' }
      : { code: 'CONTEXT_OR_BEHAVIOR', points: 60, text: context.amountBand === 'high'
        ? 'Bạn đang chuyển một khoản trên 5 triệu đồng cho người nhận mới.'
        : 'Bạn đang chuyển cho người nhận mới và đã sửa hoặc dừng lại lâu hơn thường lệ ở bước xem lại.' });
  }
  for (const [code, points, test, text] of RULES) {
    if (test(f)) reasons.push({ code, points, text: text(f) });
  }
  reasons.sort((a, b) => b.points - a.points);
  const score = reasons.reduce((sum, reason) => sum + reason.points, 0);
  return {
    engineVersion: ENGINE_VERSION,
    score,
    action: LADDER.find(([floor]) => score >= floor)[1],
    reasons,
    behavior
  };
}
