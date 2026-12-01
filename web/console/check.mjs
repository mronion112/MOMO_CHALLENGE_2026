import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApi, errorText } from './api.js';
import { measurement, eventText } from './presentation.js';

// Read the existing cases examples, then add only the fields introduced in §4.2.
const contract = await readFile(new URL('../../contracts/v2.md', import.meta.url), 'utf8');
const examples = [...contract.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
const sample = path => structuredClone(examples.find(e => e.request?.path === path).response.body);
const caseDetail = sample('/v2/cases/t2');
Object.assign(caseDetail.from, { accountId: 'a1', status: 'active' });
Object.assign(caseDetail.to, { accountId: 'acc-sample-watch-one', flagged: true, reports: 2 });
caseDetail.features = { reviewVisibleMs: 1500, editReturns: 1, hiddenCount: 0, hiddenMs: 0,
  phase: { amountVisibleMs: 2000, amountPauseCount: 0, reviewVisibleMs: 1500, reviewPauseCount: 0 },
  passive: { payeeEntryMs: 3100, payeePauseCount: 2, payeePasted: 0, amountEntryMs: 1000 } };
const summary = { windowMs: 86400000, transfers: { total: 100, byAction: { continue: 70, step_up: 10, verify: 10, hold: 7, block: 3 } }, alertsPer1000: 300, heldAmount: 6000000, restrictedAccounts: 3, frozenAccounts: 1, topRules: [{ code: 'PAYEE_FLAGGED', count: 12 }], failedLogins: 5, generatedAt: 1796086860000 };
const events = { events: [{ id: 'e2', kind: 'risk_decision', at: 1796086860000, userDisplayName: 'Mây Thử', transferId: 't2', summary: 'Lệnh bị hỏi thêm để xác minh.' }], cursor: 'older+/=' };
const watchlist = { entries: [{ accountId: 'acc-sample-watch-one', number: '880000000047', displayName: 'Hạ Sao Hư Cấu', reason: 'Cần kiểm tra', source: 'analyst', reports: 2 }] };
const calls = [], expected = [];
let expired = 0;
const api = createApi(async (path, options) => {
  const next = expected.shift(); assert.ok(next, `Unexpected request ${options.method} ${path}`);
  assert.equal(path, next.path); assert.equal(options.method, next.method);
  assert.equal(options.credentials, 'same-origin'); assert.equal(options.cache, 'no-store');
  assert.equal(options.headers.Accept, 'application/json');
  if (options.method === 'GET') { assert.equal(options.body, undefined); assert.equal(options.headers['Idempotency-Key'], undefined); }
  else {
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.match(options.headers['Idempotency-Key'], /^[a-f0-9-]{36}$/);
    assert.deepEqual(JSON.parse(options.body), next.body);
  }
  calls.push({ path, ...options });
  if (next.fail) throw new TypeError('Simulated lost response');
  return new Response(next.raw ?? (next.status === 204 ? null : JSON.stringify(next.result)), { status: next.status || 200 });
}, () => expired++);
async function check(method, path, body, result, invoke, status = 200) {
  expected.push({ method, path, body, result, status }); assert.deepEqual(await invoke(), result ?? {});
}
await check('POST', '/v2/auth/login', { username: 'chuyenvien', password: 'example-password' }, { user: { id: 'u1' } }, () => api.login({ username: 'chuyenvien', password: 'example-password' }));
await check('GET', '/v2/me', undefined, { role: 'analyst', user: { id: 'u1' }, accounts: [] }, () => api.me());
const registration = { username: 'chuyenvien', displayName: 'Chuyên viên', password: 'example-password', pin: '123456', inviteCode: 'example-invite' };
await check('POST', '/v2/auth/register', registration, { user: { id: 'u1' }, account: { id: 'a1' } }, () => api.register(registration), 201);
await check('GET', '/v2/console/summary', undefined, summary, () => api.summary());
await check('GET', '/v2/console/events', undefined, events, () => api.events());
await check('GET', '/v2/console/events?after=older%2B%2F%3D', undefined, { events: [], cursor: null }, () => api.events(events.cursor));
await check('GET', '/v2/cases?scope=all', undefined, { cases: [caseDetail], nextCursor: 'next+/=' }, () => api.cases());
await check('GET', '/v2/cases?scope=all&action=verify&status=held&q=M%C3%A2y+%26+H%E1%BA%A1&cursor=next%2B%2F%3D', undefined, { cases: [], nextCursor: null }, () => api.cases({ action: 'verify', status: 'held', q: 'Mây & Hạ', cursor: 'next+/=' }));
await check('GET', '/v2/cases/t2?scope=all', undefined, caseDetail, () => api.case('t2'));
await check('GET', '/v2/cases/id%2F%3F%23?scope=all', undefined, caseDetail, () => api.case('id/?#'));
await check('POST', '/v2/cases/t2/compare?scope=all', {}, sample('/v2/cases/t2/compare'), () => api.compare('t2'));
await check('POST', '/v2/cases/t2/review?scope=all', { review: 'follow_up', note: 'Chờ xác minh' }, { id: 't2', review: 'follow_up', note: 'Chờ xác minh' }, () => api.review('t2', { review: 'follow_up', note: 'Chờ xác minh' }));
await check('POST', '/v2/console/accounts/a1/freeze', { reason: 'Cần kiểm tra' }, { status: 'frozen' }, () => api.freeze('a1', 'Cần kiểm tra'));
await check('POST', '/v2/console/accounts/a1/unfreeze', {}, { status: 'active' }, () => api.unfreeze('a1'));
await check('POST', '/v2/console/accounts/a1/unrestrict', {}, { restrictedUntil: null }, () => api.unrestrict('a1'));
await check('GET', '/v2/console/watchlist', undefined, watchlist, () => api.watchlist());
await check('POST', '/v2/console/watchlist', { accountNumber: '880000000047', reason: 'Cần kiểm tra' }, {}, () => api.addWatch('880000000047', 'Cần kiểm tra'), 201);
await check('DELETE', '/v2/console/watchlist/acc-sample-watch-one', {}, {}, () => api.removeWatch('acc-sample-watch-one'), 204);

// Both transport failure and 5xx retain key/body. A definitive result releases them.
const freeze = { method: 'POST', path: '/v2/console/accounts/a1/freeze', body: { reason: 'Retry' } };
expected.push({ ...freeze, fail: true }); await assert.rejects(api.freeze('a1', 'Retry'), e => e.status === 0);
const uncertain = calls.at(-1);
expected.push({ ...freeze, status: 503, result: { error: 'Máy chủ bận' } }); await assert.rejects(api.freeze('a1', 'Retry'), e => e.status === 503);
assert.equal(calls.at(-1).headers['Idempotency-Key'], uncertain.headers['Idempotency-Key']);
assert.equal(calls.at(-1).body, uncertain.body);
await check('POST', freeze.path, freeze.body, { status: 'frozen' }, () => api.freeze('a1', 'Retry'));
assert.equal(calls.at(-1).headers['Idempotency-Key'], uncertain.headers['Idempotency-Key']);
await check('POST', freeze.path, freeze.body, { status: 'frozen' }, () => api.freeze('a1', 'Retry'));
assert.notEqual(calls.at(-1).headers['Idempotency-Key'], uncertain.headers['Idempotency-Key']);
// Malformed success is also uncertain, and an edited body must get a different key.
expected.push({ ...freeze, raw: '{broken' }); await assert.rejects(api.freeze('a1', 'Retry'), e => e.status === 0);
const malformedKey = calls.at(-1).headers['Idempotency-Key'];
await check('POST', freeze.path, { reason: 'Edited' }, { status: 'frozen' }, () => api.freeze('a1', 'Edited'));
assert.notEqual(calls.at(-1).headers['Idempotency-Key'], malformedKey);
api.clear();
await check('POST', freeze.path, freeze.body, { status: 'frozen' }, () => api.freeze('a1', 'Retry'));
assert.notEqual(calls.at(-1).headers['Idempotency-Key'], malformedKey);
for (const status of [400, 403, 409, 429]) {
  expected.push({ method: 'POST', path: '/v2/cases/t2/compare?scope=all', body: {}, status, result: { error: 'Không thể thực hiện' } });
  await assert.rejects(api.compare('t2'), e => e.status === status && e.message === 'Không thể thực hiện');
}
assert.equal(expired, 0);
expected.push({ method: 'POST', path: '/v2/auth/login', body: { username: 'x', password: 'x' }, status: 401, result: { error: 'Sai mật khẩu', remainingAttempts: 2 } });
await assert.rejects(api.login({ username: 'x', password: 'x' }), e => e.status === 401 && errorText(e).includes('2 lần thử'));
assert.equal(expired, 0, 'Wrong password is not an expired session');
expected.push({ method: 'GET', path: '/v2/console/summary', status: 401, result: { error: 'Phiên hết hạn' } });
await assert.rejects(api.summary(), e => e.status === 401); assert.equal(expired, 1);
await check('POST', '/v2/auth/logout', {}, { ok: true }, () => api.logout());
assert.equal(expected.length, 0);
assert.equal(measurement('payeeEntryMs', 1500), '1,5 giây');
assert.equal(measurement('payeePasted', 0), 'Không');
assert.equal(measurement('hiddenMs', null), 'Không đo');
assert.match(eventText({ kind: 'transfer.assessed', detail: { status: 'verify' } }), /Chờ trả lời/);
assert.match(eventText({ kind: 'transfer.responded', detail: { choice: 'hold', answer: 'unsure' } }), /Chưa chắc/);
console.log(`Console contract checks passed (${calls.length} requests): §4.2, auth, cursors, idempotency, errors, Vietnamese measurements.`);
