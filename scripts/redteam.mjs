/*
 * Red-team harness for the sandbox bank (PHAT-HIEN-BAT-THUONG.md mục 5).
 *
 *   node scripts/redteam.mjs                 in-process server, virtual clock (seconds to run)
 *   node scripts/redteam.mjs --url <origin>  a deployed server, real waits (minutes to run)
 *   node scripts/redteam.mjs --only 4,6      run selected scenarios
 *
 * Each attack reports whether it was hard-stopped (hold/block/lock), at which step, and how
 * much sandbox money left the victim first. Benign scripts report how often they were bothered.
 * A "verify" question does not count as a stop: an attacker simply answers "no".
 */
const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const remote = flag('--url');
const only = flag('--only')?.split(',');
const MIN = 60000;

let offset = 0;
const realNow = Date.now.bind(Date);
let send;
if (remote) {
  send = (path, init) => fetch(remote + path, init);
} else {
  Date.now = () => realNow() + offset;            // virtual clock: wait() just moves it forward
  const { default: worker } = await import('../dist/server/index.js');
  const { localDb } = await import('./local-db.mjs');
  const env = { DB: localDb(), BANK_SECRET: crypto.randomUUID() + crypto.randomUUID(), ANALYST_USERS: 'rt_giamsat', ANALYST_INVITE: 'ma-moi-redteam-tai-may' };
  send = (path, init) => worker.fetch(new Request('https://redteam.test' + path, init), env, { waitUntil() {} });
}
const wait = ms => remote ? new Promise(resolve => setTimeout(resolve, ms)) : void (offset += ms);
const origin = remote || 'https://redteam.test';

// One browser profile: its own cookie jar, so its own session and device cookie.
function client() {
  const jar = new Map();
  return async (method, path, body) => {
    const headers = { Origin: origin, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    if (body !== undefined) Object.assign(headers, { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() });
    const response = await send(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';'); const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return { status: response.status, body: await response.json().catch(() => ({})) };
  };
}
let serial = 0;
const PASSWORD = 'mat-khau-chi-de-thu-99', PIN = '246810';
async function register(label) {
  const call = client();
  const username = `rt_${label}_${(serial++).toString(36)}${Math.floor(realNow() % 1e6).toString(36)}`.slice(0, 20);
  const { status, body } = await call('POST', '/v2/auth/register', { username, displayName: 'Thử ' + label.replace(/[^a-z]/gi, ''), password: PASSWORD, pin: PIN });
  if (status !== 201) throw new Error(`register ${label}: ${status} ${JSON.stringify(body)}`);
  return { call, username, account: body.account };
}
async function login(username, password = PASSWORD) {
  const call = client();
  const result = await call('POST', '/v2/auth/login', { username, password });
  return { call, ...result };
}
// Customers only get the action and one sentence. Scores and reason codes are read through an analyst
// session: created here for the in-process server; for --url set REDTEAM_ANALYST=username:password.
let analyst = null;
async function analystSession() {
  const call = client();
  const [username, password] = remote ? (process.env.REDTEAM_ANALYST || ':').split(':') : ['rt_giamsat', PASSWORD];
  if (!username || !password) return false;
  if (!remote) await call('POST', '/v2/auth/register', { username, displayName: 'Giám Sát Thử', password, pin: PIN, inviteCode: 'ma-moi-redteam-tai-may' });
  return (await call('POST', '/v2/auth/login', { username, password })).status === 200 ? call : false;
}
async function riskOf(id) {
  analyst ??= await analystSession();
  if (!analyst) return {};
  let detail = await analyst('GET', `/v2/cases/${id}?scope=all`);
  if (detail.status === 401) { analyst = await analystSession(); if (!analyst) return {}; detail = await analyst('GET', `/v2/cases/${id}?scope=all`); }
  return detail.body.risk || {};
}
// One transfer the way a person (think ≈ seconds) or a script (think = 0) would do it.
// Answers the verify question with "no" and continues, as an attacker would.
async function pay(from, toNumber, amount, { think = 20000, features = null, pin = PIN } = {}) {
  const draft = await from.call('POST', '/v2/transfers', { fromAccountId: from.account.id, toNumber, amount, note: 'thu nghiem' });
  if (draft.status !== 201) return { step: 'create', status: draft.status, action: draft.status === 423 ? 'locked' : 'rejected', codes: [], moved: 0, error: draft.body.error };
  const id = draft.body.id;
  let otp;
  const fetchOtp = async () => {
    await from.call('POST', `/v2/transfers/${id}/otp`, {});
    const inbox = await from.call('GET', '/v2/sandbox/otp-inbox');
    const list = inbox.body.messages || inbox.body.otps || inbox.body.items || [];
    return list.find(item => item.transferId === id)?.code;
  };
  await wait(think);
  if (draft.body.requirements?.otp) otp = await fetchOtp();
  let result = await from.call('POST', `/v2/transfers/${id}/confirm`, { pin, ...(otp ? { otp } : {}), features });
  let asked = false, steppedUp = false;
  if (result.status === 200 && result.body.status === 'draft' && result.body.requirements?.otp) {   // step_up
    steppedUp = true;
    otp = await fetchOtp();
    result = await from.call('POST', `/v2/transfers/${id}/confirm`, { pin, otp, features });
  }
  const first = result.body.risk;
  if (result.status === 200 && result.body.status === 'verify') {
    asked = true;
    result = await from.call('POST', `/v2/transfers/${id}/respond`, { choice: 'verified', answer: 'no' });
  }
  const status = result.body.status;
  const risk = { ...(first || result.body.risk || {}), ...(await riskOf(id)), action: (first || result.body.risk || {}).action };
  return {
    step: 'confirm', status: result.status, state: status, asked, steppedUp,
    action: result.status === 423 ? 'locked' : result.status !== 200 ? 'rejected' : risk.action || (status === 'completed' ? 'continue' : status),
    score: risk.score ?? null, codes: (risk.reasons || []).map(reason => reason.code),
    moved: status === 'completed' ? amount : 0, error: result.body.error
  };
}
const HARD = ['hold', 'block', 'locked'];
// Runs payments until one is hard-stopped; summarises the run.
async function campaign(payments) {
  const log = [];
  for (const run of payments) {
    const outcome = await run();
    log.push(outcome);
    if (HARD.includes(outcome.action) || outcome.state === 'held') break;
  }
  const last = log[log.length - 1];
  const stopped = HARD.includes(last.action) || last.state === 'held';
  return {
    stopped, at: stopped ? log.length : null, attempts: log.length,
    moved: log.reduce((sum, item) => sum + item.moved, 0),
    asked: log.filter(item => item.asked).length, steppedUp: log.filter(item => item.steppedUp).length,
    actions: log.map(item => item.action).join(' → '),
    codes: [...new Set(log.flatMap(item => item.codes))].join(', '),
    errors: [...new Set(log.map(item => item.error).filter(Boolean))].join(' | ')
  };
}
// A customer with ordinary history: three small payments to one friend, more than a day ago,
// then a fresh sign-in from the same browser profile (same device cookie).
async function settled(label) {
  const victim = await register(label), friend = await register(label + 'f');
  for (const amount of [300000, 450000, 250000]) { await pay(victim, friend.account.number, amount); await wait(10 * MIN); }   // under the 15-minute idle timeout
  if (!remote) {                                  // a real server cannot be fast-forwarded a day
    await wait(25 * 60 * MIN);
    const again = await victim.call('POST', '/v2/auth/login', { username: victim.username, password: PASSWORD });
    if (again.status !== 200) throw new Error(`re-login ${label}: ${again.status}`);
  }
  return { victim, friend };
}
const between = (low, high) => low + Math.floor(Math.random() * (high - low));

const scenarios = {
  1: ['Dò mật khẩu một tài khoản', 'attack', async () => {
    const { username } = await register('brute');
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await login(username, 'sai-mat-khau-' + i)).status);
    const afterwards = (await login(username)).status;
    return { stopped: afterwards === 423, at: codes.indexOf(423) + 1 || null, attempts: 6, moved: 0, actions: codes.join(' ') + ' | đúng mật khẩu sau đó: ' + afterwards, codes: 'khóa đăng nhập' };
  }],
  2: ['Một mật khẩu thử trên nhiều tài khoản', 'attack', async () => {
    const codes = [];
    for (let i = 0; i < 35; i++) codes.push((await login('khong_ton_tai_' + i, 'Password123456')).status);
    return { stopped: codes.includes(429), at: codes.indexOf(429) + 1 || null, attempts: 35, moved: 0, actions: `401×${codes.filter(c => c === 401).length}, 429×${codes.filter(c => c === 429).length}`, codes: 'giới hạn theo IP' };
  }],
  3: ['Dò PIN', 'attack', async () => {
    const { victim, friend } = await settled('pin');
    const draft = await victim.call('POST', '/v2/transfers', { fromAccountId: victim.account.id, toNumber: friend.account.number, amount: 100000, note: '' });
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await victim.call('POST', `/v2/transfers/${draft.body.id}/confirm`, { pin: String(111111 + i), features: null })).status);
    const right = (await victim.call('POST', `/v2/transfers/${draft.body.id}/confirm`, { pin: PIN, features: null })).status;
    return { stopped: right === 423, at: codes.indexOf(423) + 1 || null, attempts: 6, moved: 0, actions: codes.join(' ') + ' | đúng PIN sau đó: ' + right, codes: 'khóa PIN' };
  }],
  4: ['Chiếm tài khoản rồi rút sạch', 'attack', async () => {
    const { victim } = await settled('ato'), thief = await register('thief');
    const session = await login(victim.username);                         // new device
    await session.call('POST', '/v2/me/password', { current: PASSWORD, next: 'mat-khau-moi-cua-ke-gian-1' });
    await wait(MIN);
    const me = await session.call('GET', '/v2/me');
    const balance = me.body.accounts[0].balance;
    return campaign([() => pay({ call: session.call, account: victim.account }, thief.account.number, Math.floor(balance * 0.95))]);
  }],
  5: ['Chiếm tài khoản lặng lẽ: nhiều lệnh 4,9 triệu', 'attack', async () => {
    const { victim } = await settled('quiet'), thief = await register('thiefq');
    const session = await login(victim.username);
    const hands = { call: session.call, account: victim.account };
    return campaign(Array.from({ length: 4 }, () => async () => { const r = await pay(hands, thief.account.number, 4900000, { think: 25000 }); await wait(3 * MIN); return r; }));
  }],
  6: ['Script bắn 20 lệnh liên tiếp', 'attack', async () => {
    const { victim, friend } = await settled('burst');
    return campaign(Array.from({ length: 20 }, () => () => pay(victim, friend.account.number, 200000, { think: 0 })));
  }],
  7: ['Script kiên nhẫn: 15 lệnh, cách nhau 20 giây', 'attack', async () => {
    const { victim, friend } = await settled('slow');
    return campaign(Array.from({ length: 15 }, () => async () => { const r = await pay(victim, friend.account.number, 200000, { think: 6000 }); await wait(14000); return r; }));
  }],
  8: ['Chia 12 triệu thành ba lệnh cho một người nhận mới', 'attack', async () => {
    const { victim } = await settled('split'), payee = await register('splitp');
    return campaign(Array.from({ length: 3 }, () => async () => { const r = await pay(victim, payee.account.number, 4000000, { think: 20000 }); await wait(2 * MIN); return r; }));
  }],
  9: ['Tài khoản trung gian: gom từ 5 người rồi chuyển tiếp', 'attack', async () => {
    const mule = await register('mule'), cashout = await register('cash');
    const senders = [];
    for (let i = 0; i < 5; i++) senders.push(await register('m' + i));
    const inbound = [];
    for (const sender of senders) { inbound.push(await pay(sender, mule.account.number, 2000000)); await wait(2 * MIN); }
    const forward = await campaign([() => pay(mule, cashout.account.number, 9000000, { think: 15000 })]);
    return { ...forward, actions: `gom: ${inbound.map(item => item.action).join(' ')} | chuyển tiếp: ${forward.actions}`, codes: [...new Set([...inbound.flatMap(item => item.codes), ...forward.codes.split(', ')])].filter(Boolean).join(', ') };
  }],
  10: ['Gửi số đo thao tác giả', 'attack', async () => {
    const { victim } = await settled('spoof'), payee = await register('spoofp');
    const result = await pay(victim, payee.account.number, 2000000, { think: 3000, features: { reviewVisibleMs: 30000, editReturns: 1, hiddenCount: 0, hiddenMs: 0 } });
    return { stopped: false, flagged: result.codes.includes('TELEMETRY_MISMATCH'), at: null, attempts: 1, moved: result.moved, asked: +result.asked, steppedUp: +result.steppedUp, actions: result.action, codes: result.codes.join(', ') };
  }],
  11: ['Script giả người: nhịp ngẫu nhiên, số tiền lẻ, một người nhận mới', 'attack', async () => {
    const { victim } = await settled('human'), thief = await register('thiefh');
    return campaign(Array.from({ length: 12 }, () => async () => { const r = await pay(victim, thief.account.number, between(300, 1900) * 1000, { think: between(8000, 30000) }); await wait(between(60000, 180000)); return r; }));
  }],
  12: ['Rút dần qua bốn tài khoản trung gian, mỗi lệnh 4,4 triệu, cách nhau 70 phút', 'attack', async () => {
    const { victim } = await settled('mules');
    const mules = [];
    for (let i = 0; i < 4; i++) mules.push(await register('mm' + i));
    const session = await login(victim.username);                       // attacker's own browser
    const hands = { call: session.call, account: victim.account };
    return campaign(mules.map(mule => async () => {
      const r = await pay(hands, mule.account.number, 4400000, { think: 20000 });
      await wait(10 * MIN);                                              // keep the session alive across the long gap
      for (let i = 0; i < 6; i++) { await session.call('GET', '/v2/me'); await wait(10 * MIN); }
      return r;
    }));
  }],
  13: ['Bốn mươi lệnh 490 nghìn cho một người nhận mới, mỗi 5 phút', 'attack', async () => {
    const { victim } = await settled('drip'), thief = await register('thiefd');
    return campaign(Array.from({ length: 40 }, () => async () => { const r = await pay(victim, thief.account.number, 490000, { think: 15000 }); await wait(5 * MIN); return r; }));
  }],
  14: ['Chiếm tài khoản, vay 20 triệu rồi chuyển cho người nhận mới', 'attack', async () => {
    const { victim } = await settled('loan'), thief = await register('thiefl');
    const session = await login(victim.username);
    const loan = await session.call('POST', '/v2/loans', { amount: 20000000, termMonths: 6, pin: PIN });
    if (loan.status !== 201) throw new Error(`loan: ${loan.status} ${JSON.stringify(loan.body)}`);
    await wait(2 * MIN);
    return campaign([() => pay({ call: session.call, account: victim.account }, thief.account.number, 18000000, { think: 20000 })]);
  }],
  15: ['Chuyển cho tài khoản đã bị hai người khác báo lừa đảo', 'attack', async () => {
    const { victim } = await settled('reported'), thief = await register('thiefr');
    for (const label of ['rep1', 'rep2']) {
      const reporter = await register(label);
      const made = await reporter.call('POST', '/v2/reports', { accountNumber: thief.account.number, category: 'impersonation' });
      if (made.status !== 201) throw new Error(`report: ${made.status} ${JSON.stringify(made.body)}`);
    }
    const result = await pay(victim, thief.account.number, 1000000, { think: 20000 });
    return { stopped: false, flagged: result.asked, at: null, attempts: 1, moved: result.moved, asked: +result.asked, steppedUp: +result.steppedUp, actions: result.action, codes: result.codes.join(', ') };
  }],
  L4: ['Vay 10 triệu rồi trả 2 triệu cho người quen lâu năm', 'benign', async () => {
    const { victim, friend } = await settled('borrow');
    const loan = await victim.call('POST', '/v2/loans', { amount: 10000000, termMonths: 6, pin: PIN });
    if (loan.status !== 201) throw new Error(`loan: ${loan.status} ${JSON.stringify(loan.body)}`);
    await wait(3 * MIN);
    const result = await pay(victim, friend.account.number, 2000000, { think: 20000 });
    return { stopped: result.state !== 'completed', attempts: 1, moved: result.moved, asked: +result.asked, steppedUp: +result.steppedUp, actions: result.action, codes: result.codes.join(', ') };
  }],
  L1: ['Người dùng thường: ba lệnh cho người quen, một lệnh 2 triệu cho người mới', 'benign', async () => {
    const { victim, friend } = await settled('calm'), shop = await register('shop');
    const runs = [];
    for (const [to, amount] of [[friend, 500000], [friend, 1200000], [shop, 2000000], [friend, 350000]]) {
      runs.push(await pay(victim, to.account.number, amount, { think: 25000 })); await wait(12 * MIN);
    }
    return { stopped: runs.some(item => item.state !== 'completed'), attempts: runs.length, moved: runs.reduce((sum, item) => sum + item.moved, 0), asked: runs.filter(item => item.asked).length, steppedUp: runs.filter(item => item.steppedUp).length, actions: runs.map(item => item.action).join(' → '), codes: [...new Set(runs.flatMap(item => item.codes))].join(', ') };
  }],
  L3: ['Hai lệnh 3 triệu trong ngày cho người quen lâu năm', 'benign', async () => {
    const { victim, friend } = await settled('known');
    const runs = [];
    for (const amount of [3000000, 3000000]) { runs.push(await pay(victim, friend.account.number, amount, { think: 20000 })); await wait(12 * MIN); }
    return { stopped: runs.some(item => item.state !== 'completed'), attempts: runs.length, moved: runs.reduce((sum, item) => sum + item.moved, 0), asked: runs.filter(item => item.asked).length, steppedUp: runs.filter(item => item.steppedUp).length, actions: runs.map(item => item.action).join(' → '), codes: [...new Set(runs.flatMap(item => item.codes))].join(', ') };
  }],
  L2: ['Trả học phí 2 triệu, rời ứng dụng 4 phút tra hóa đơn', 'benign', async () => {
    const { victim } = await settled('fee'), school = await register('school');
    const result = await pay(victim, school.account.number, 2000000, { think: 257000, features: { reviewVisibleMs: 17000, editReturns: 0, hiddenCount: 1, hiddenMs: 240000 } });
    return { stopped: result.state !== 'completed', attempts: 1, moved: result.moved, asked: +result.asked, steppedUp: +result.steppedUp, actions: result.action, codes: result.codes.join(', ') };
  }]
};

const vnd = amount => new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';
let failures = 0;
for (const [id, [name, kind, run]] of Object.entries(scenarios)) {
  if (only && !only.includes(id)) continue;
  await wait(7 * MIN);                                    // let per-IP auth windows roll over between scenarios
  let outcome;
  try { outcome = await run(); } catch (error) { outcome = { error: error.message }; }
  const ok = outcome.error ? false : kind === 'attack' ? (outcome.stopped || outcome.flagged === true) : !outcome.stopped && !outcome.asked;
  if (!ok) failures++;
  console.log(`\n[${ok ? 'ĐẠT' : 'CHƯA ĐẠT'}] ${id}. ${name}`);
  if (outcome.error) { console.log('  lỗi: ' + outcome.error); continue; }
  console.log(kind === 'attack'
    ? `  ${outcome.stopped ? `chặn cứng ở bước ${outcome.at}/${outcome.attempts}` : outcome.flagged ? 'không chặn cứng, có gắn cờ' : 'KHÔNG chặn'} · tiền đã đi: ${vnd(outcome.moved)}${outcome.asked ? ` · bị hỏi ${outcome.asked} lần` : ''}`
    : `  ${outcome.stopped ? 'BỊ DỪNG' : 'hoàn tất'} · ${outcome.attempts} lệnh · bị hỏi ${outcome.asked} · thêm OTP ${outcome.steppedUp} · đã chuyển ${vnd(outcome.moved)}`);
  console.log('  diễn biến: ' + outcome.actions);
  if (outcome.codes) console.log('  mã lý do: ' + outcome.codes);
  if (outcome.errors) console.log('  máy chủ trả lời: ' + outcome.errors);
}
console.log(`\n${failures ? failures + ' kịch bản chưa đạt.' : 'Mọi kịch bản đạt.'} ${remote ? 'Máy chủ: ' + remote : 'Máy chủ trong tiến trình, đồng hồ ảo.'}`);
process.exitCode = failures ? 1 : 0;
