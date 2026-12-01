import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import worker from '../dist/server/index.js';
import { localDb } from '../scripts/local-db.mjs';
import { percentile } from './benchmark-metrics.mjs';

const MINUTE = 60000;
const DAY = 86400000;
let serial = 0;

function client(base, latencies) {
  const jar = new Map();
  return async (method, path, body, key) => {
    const headers = { Origin: base, Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; ') };
    if (body !== undefined) Object.assign(headers, { 'Content-Type': 'application/json', 'Idempotency-Key': key || crypto.randomUUID() });
    const start = performance.now();
    const response = await fetch(base + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    latencies.push(performance.now() - start);
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';'); const index = pair.indexOf('=');
      if (index >= 0) jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return { status: response.status, body: await response.json().catch(() => ({})) };
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(`API integration assertion failed: ${message}`);
}

export async function runApiIntegration() {
  const db = localDb();
  const env = { DB: db, BANK_SECRET: crypto.randomUUID() + crypto.randomUUID(), ANALYST_USERS: 'unused_analyst', ANALYST_INVITE: crypto.randomUUID(), PBKDF2_ITERATIONS: '100000' };
  const now = Date.now.bind(Date);
  let offset = 0;
  Date.now = () => now() + offset;
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const host = req.headers.host || `127.0.0.1:${server.address().port}`;
      const base = `http://${host}`;
      const request = new Request(new URL(req.url, base), {
        method: req.method,
        headers: req.headers,
        ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: Buffer.concat(chunks) })
      });
      const response = await worker.fetch(request, env, { waitUntil: promise => promise.catch(() => {}) });
      const headers = Object.fromEntries(response.headers);
      if (response.headers.has('set-cookie')) headers['set-cookie'] = response.headers.getSetCookie();
      res.writeHead(response.status, headers);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const latencies = [];
  const cases = [];
  const makeIdentity = label => {
    const suffix = (++serial).toString(36) + Math.floor(now() % 0x100000).toString(36);
    return { username: `rt${label}${suffix}`.slice(0, 20), displayName: `Thử ${label}` };
  };
  const register = async (label, password = `OnlyForLocalTest!${crypto.randomUUID()}`) => {
    const call = client(base, latencies), identity = makeIdentity(label);
    const result = await call('POST', '/v2/auth/register', { ...identity, password, pin: '246810' });
    assert(result.status === 201, `register ${label} returned ${result.status}`);
    return { call, account: result.body.account, username: identity.username, password, pin: '246810' };
  };
  const otpFor = async (account, transferId) => {
    const issued = await account.call('POST', `/v2/transfers/${transferId}/otp`, {});
    assert(issued.status === 200, `OTP issue returned ${issued.status}`);
    const inbox = await account.call('GET', '/v2/sandbox/otp-inbox');
    const messages = inbox.body.messages || inbox.body.otps || inbox.body.items || [];
    const message = messages.find(item => item.transferId === transferId);
    assert(message?.code, 'OTP inbox did not return this account\'s sandbox code');
    return message.code;
  };
  const createDraft = async (account, toNumber, amount) => {
    const result = await account.call('POST', '/v2/transfers', {
      fromAccountId: account.account.id, toNumber, amount, note: 'API benchmark local synthetic case'
    });
    assert(result.status === 201, `create transfer returned ${result.status}`);
    return result.body;
  };
  const confirm = async (account, draft, key = crypto.randomUUID()) => {
    const otp = draft.requirements?.otp ? await otpFor(account, draft.id) : undefined;
    const before = await account.call('GET', '/v2/me');
    const balance = before.body.accounts[0].balance;
    const body = { pin: account.pin, features: null, ...(otp ? { otp } : {}) };
    const response = await account.call('POST', `/v2/transfers/${draft.id}/confirm`, body, key);
    const after = await account.call('GET', '/v2/me');
    return { response, balanceBefore: balance, balanceAfter: after.body.accounts[0].balance,
      restrictedUntil: after.body.accounts[0].restrictedUntil, body, key };
  };
  const ledgerFor = async transferId => db.prepare('SELECT direction,amount FROM ledger_entries WHERE transfer_id=? ORDER BY direction').bind(transferId).all();
  const pay = async (account, toNumber, amount) => {
    const draft = await createDraft(account, toNumber, amount);
    // API setup should resemble a human confirmation, not trip the engine's scripted-speed rule.
    offset += 5000;
    return { draft, ...(await confirm(account, draft)) };
  };
  try {
    // First establish a normal, settled payment and age it outside the 24-hour new-payee window.
    const victim = await register('victim');
    const established = await register('relative');
    const seedPayment = await pay(victim, established.account.number, 200000);
    assert(seedPayment.response.status === 200 && seedPayment.response.body.status === 'completed', `normal seed payment did not complete: ${JSON.stringify(seedPayment.response)}`);
    offset += 25 * HOUR_MS;
    const relogin = await victim.call('POST', '/v2/auth/login', { username: victim.username, password: victim.password });
    assert(relogin.status === 200, 'same-device session refresh failed after virtual clock advance');

    // Simulate a credential-change event in a valid session; the browser-like session below uses a new device cookie.
    const attackerPassword = `AttackerSession!${crypto.randomUUID()}`;
    const changed = await victim.call('POST', '/v2/me/password', { current: victim.password, next: attackerPassword });
    assert(changed.status === 200, 'password-change event setup failed');
    victim.password = attackerPassword;
    const attacker = client(base, latencies);
    const attackerLogin = await attacker('POST', '/v2/auth/login', { username: victim.username, password: attackerPassword });
    assert(attackerLogin.status === 200, 'unfamiliar session login failed');
    const cashout = await register('cashout');
    const current = await attacker('GET', '/v2/me');
    const before = current.body.accounts[0].balance;
    const maliciousDraft = await createDraft({ call: attacker, account: current.body.accounts[0], pin: victim.pin }, cashout.account.number, Math.floor(before * 0.95));
    const malicious = await confirm({ call: attacker, account: current.body.accounts[0], pin: victim.pin }, maliciousDraft);
    const balanceUnchanged = malicious.balanceAfter === malicious.balanceBefore;
    const storedDecision = await db.prepare('SELECT risk_json FROM bank_transfers WHERE id=?').bind(maliciousDraft.id).first();
    const analystRisk = storedDecision?.risk_json ? JSON.parse(storedDecision.risk_json) : null;
    const auditRow = await db.prepare("SELECT detail_json FROM audit_events WHERE transfer_id=? AND kind='risk_decision' ORDER BY created_at DESC LIMIT 1").bind(maliciousDraft.id).first();
    const auditDecision = auditRow?.detail_json ? JSON.parse(auditRow.detail_json) : null;
    const explainedToAnalyst = analystRisk?.action === malicious.response.body.risk?.action &&
      Number.isSafeInteger(analystRisk.score) && analystRisk.reasons?.length > 0 &&
      auditDecision?.score === analystRisk.score && auditDecision?.codes?.length === analystRisk.reasons.length;
    assert(explainedToAnalyst, 'stored decision and risk_decision audit did not retain analyst score/reasons');
    const attackCodes = analystRisk.reasons.map(reason => reason.code).join(', ');
    const attackPassed = malicious.response.status === 200 && malicious.response.body.status === 'held' &&
      malicious.response.body.risk?.action === 'block' && balanceUnchanged && explainedToAnalyst &&
      Number.isFinite(malicious.restrictedUntil) && malicious.restrictedUntil > Date.now();
    cases.push({
      name: 'new-device credential-change balance-drain takeover',
      kind: 'actual-local-worker',
      outcome: `${malicious.response.body.risk?.action || 'unknown'} / ${malicious.response.body.status}; balance ${balanceUnchanged ? 'unchanged' : 'changed'}; ${attackCodes}`,
      action: malicious.response.body.risk?.action ?? null,
      status: malicious.response.body.status ?? null,
      analystExplanation: { engineVersion: analystRisk.engineVersion, score: analystRisk.score,
        reasonCodes: analystRisk.reasons.map(reason => reason.code), auditCodes: auditDecision.codes },
      customerResponse: 'Action and one safe explanation only; score and internal reason codes are read from stored analyst evidence.',
      balanceBefore: malicious.balanceBefore,
      balanceAfter: malicious.balanceAfter,
      accountRestrictedUntil: malicious.restrictedUntil,
      passed: attackPassed
    });

    // A separate customer with an ordinary first transfer should complete without a hard stop.
    const ordinary = await register('ordinary');
    const ordinaryPayee = await register('shop');
    const normal = await pay(ordinary, ordinaryPayee.account.number, 250000);
    const normalPassed = normal.response.status === 200 && normal.response.body.status === 'completed' &&
      normal.response.body.risk?.action === 'continue' && normal.balanceAfter === normal.balanceBefore - 250000;
    cases.push({ name: 'ordinary first low-value transfer', kind: 'actual-local-worker',
      outcome: `${normal.response.body.risk?.action || 'unknown'} / ${normal.response.body.status}; debited ${normal.balanceBefore - normal.balanceAfter} VND`,
      action: normal.response.body.risk?.action ?? null, status: normal.response.body.status ?? null,
      balanceBefore: normal.balanceBefore, balanceAfter: normal.balanceAfter, passed: normalPassed });

    // Same Idempotency-Key and body must replay one completion and one debit only.
    const retryUser = await register('retry');
    const retryPayee = await register('retryto');
    const draft = await createDraft(retryUser, retryPayee.account.number, 180000);
    offset += 5000;
    const retryOtp = draft.requirements?.otp ? await otpFor(retryUser, draft.id) : undefined;
    const confirmBody = { pin: retryUser.pin, features: null, ...(retryOtp ? { otp: retryOtp } : {}) };
    const key = crypto.randomUUID();
    const first = await retryUser.call('POST', `/v2/transfers/${draft.id}/confirm`, confirmBody, key);
    const replay = await retryUser.call('POST', `/v2/transfers/${draft.id}/confirm`, confirmBody, key);
    const ledger = await ledgerFor(draft.id);
    const debitCount = ledger.results.filter(row => row.direction === 'debit').length;
    const retryPassed = first.status === 200 && replay.status === 200 && first.body.status === 'completed' &&
      JSON.stringify(first.body) === JSON.stringify(replay.body) && debitCount === 1;
    cases.push({ name: 'idempotent confirm replay', kind: 'api-integrity-control',
      outcome: `${first.body.status || first.status} replayed; debit ledger rows=${debitCount}`,
      status: first.body.status ?? null, debitRows: debitCount, passed: retryPassed });

    // Concurrent requests are also exercised; the ledger must remain exactly-once.
    const raceUser = await register('race');
    const racePayee = await register('raceto');
    const raceDraft = await createDraft(raceUser, racePayee.account.number, 120000);
    offset += 5000;
    const raceOtp = raceDraft.requirements?.otp ? await otpFor(raceUser, raceDraft.id) : undefined;
    const raceBody = { pin: raceUser.pin, features: null, ...(raceOtp ? { otp: raceOtp } : {}) };
    const raceResults = await Promise.all([
      raceUser.call('POST', `/v2/transfers/${raceDraft.id}/confirm`, raceBody, crypto.randomUUID()),
      raceUser.call('POST', `/v2/transfers/${raceDraft.id}/confirm`, raceBody, crypto.randomUUID())
    ]);
    const raceLedger = await ledgerFor(raceDraft.id);
    const raceDebits = raceLedger.results.filter(row => row.direction === 'debit').length;
    const racePassed = raceDebits === 1 && raceResults.every(result => result.status === 200 || result.status === 409);
    cases.push({ name: 'concurrent confirm race', kind: 'api-integrity-control',
      outcome: `HTTP ${raceResults.map(result => result.status).join('/')} ; debit ledger rows=${raceDebits}`,
      statuses: raceResults.map(result => result.status), debitRows: raceDebits, passed: racePassed });

    return {
      executionBoundary: 'In-process built Worker, HTTP loopback server, fresh isolated SQLite database; synthetic accounts only.',
      remoteTargetUsed: false,
      virtualClockUsed: true,
      cases,
      latencyMs: {
        median: percentile(latencies, 0.5) ?? 0,
        p95: percentile(latencies, 0.95) ?? 0,
        p99: percentile(latencies, 0.99) ?? 0,
        requestCount: latencies.length
      },
      passed: cases.every(row => row.passed)
    };
  } finally {
    Date.now = now;
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
}

const HOUR_MS = 60 * MINUTE;
