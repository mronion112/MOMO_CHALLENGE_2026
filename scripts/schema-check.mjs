import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { localDb } from './local-db.mjs';

const db = localDb(); // luôn bắt đầu bằng SQLite trống, không chạm DB dùng thử đang chạy
const now = Date.now() - 1000;
const statement = (sql, ...values) => db.prepare(sql).bind(...values);
const run = (sql, ...values) => statement(sql, ...values).run();
const rows = async (sql, ...values) => (await statement(sql, ...values).all()).results;
const scalar = async (sql, ...values) => statement(sql, ...values).first('n');
const balance = id => scalar('SELECT balance AS n FROM accounts WHERE id = ?', id);
const context = JSON.stringify({ newPayee: true, amountBand: 'low', payeeFlagged: false });
const assessment = JSON.stringify({ action: 'continue', coverage: 'insufficient', reasons: ['Kiểm lược đồ.'],
  modelVersion: 'schema-test', policyVersion: 'schema-test', score: null });
const draftStatement = (id, amount = 250000, from = 'a-test', to = 'b-test', kind = 'transfer') =>
  statement('INSERT INTO bank_transfers (id, from_account_id, to_account_id, amount, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, from, to, amount, kind, now);
const completeStatement = id => statement(`UPDATE bank_transfers SET status = 'completed',
  context_json = ?, features_json = 'null', assessment_json = ?, pin_verified_at = ? WHERE id = ?`,
  context, assessment, now, id);
async function snapshot() {
  const result = {};
  for (const table of ['accounts', 'bank_transfers', 'ledger_entries', 'notifications', 'audit_events', 'bank_idempotency']) {
    result[table] = await rows(`SELECT * FROM ${table} ORDER BY rowid`);
  }
  return result;
}
async function assertBalanced() {
  const totals = await rows('SELECT direction, COUNT(*) AS count, SUM(amount) AS amount FROM ledger_entries GROUP BY direction ORDER BY direction');
  assert.equal(totals.length, 2);
  assert.equal(totals[0].count, totals[1].count);
  assert.equal(totals[0].amount, totals[1].amount);
  assert.equal(await scalar(`SELECT COUNT(*) AS n FROM bank_transfers t WHERE t.status = 'completed' AND
    ((SELECT COUNT(*) FROM ledger_entries l WHERE l.transfer_id = t.id) <> 2 OR
     (SELECT COUNT(*) FROM notifications n WHERE n.transfer_id = t.id) <> 2 OR
     (SELECT COUNT(*) FROM audit_events a WHERE a.transfer_id = t.id AND a.kind = 'transfer.completed') <> 1)`), 0);
}

try {
  const expected = ['users', 'sessions', 'auth_throttle', 'accounts', 'bank_transfers', 'ledger_entries',
    'otp_challenges', 'beneficiaries', 'notifications', 'audit_events', 'watchlist', 'bank_idempotency', 'loans', 'reports'];
  const tables = (await rows("SELECT name FROM sqlite_master WHERE type = 'table'")).map(row => row.name);
  assert.ok(expected.every(name => tables.includes(name)));
  assert.deepEqual((await rows('SELECT version FROM nhipan_schema ORDER BY version')).map(row => row.version), [0, 1, 2, 3]);
  assert.equal(await scalar('PRAGMA foreign_keys'), null); // pragma không có cột n
  assert.equal((await db.prepare('PRAGMA foreign_keys').first()).foreign_keys, 1);
  assert.equal(await scalar('SELECT COUNT(*) AS n FROM accounts'), 10);
  assert.equal(await scalar('SELECT COUNT(*) AS n FROM watchlist'), 2);
  const samples = await rows("SELECT number FROM accounts WHERE kind = 'payment'");
  for (const { number } of samples) {
    const sum = [...number].reverse().map(Number).reduce((total, value, index) => {
      const digit = index % 2 ? value * 2 : value;
      return total + (digit > 9 ? digit - 9 : digit);
    }, 0);
    assert.equal(sum % 10, 0, 'seed Luhn');
  }
  // PHC-shaped placeholders only; this script tests the DB, not hashing/authentication.
  for (const [id, username, name] of [['u-a', 'schema_a', 'Mây Thử'], ['u-b', 'schema_b', 'Sương Thử']]) {
    await run(`INSERT INTO users (id, username, display_name, kind, password_hash, pin_hash, created_at)
      VALUES (?, ?, ?, 'member', '$test$not-a-secret-hash', '$test$not-a-secret-hash', ?)`, id, username, name, now);
  }
  for (const [id, user, number, name, initial] of [
    ['a-test', 'u-a', '990000000010', 'Mây Thử', 1000000],
    ['b-test', 'u-b', '990000000028', 'Sương Thử', 200000]
  ]) await run('INSERT INTO accounts (id, user_id, number, name, balance, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, user, number, name, initial, now);

  await draftStatement('t-good').run();
  await completeStatement('t-good').run();
  assert.equal(await balance('a-test'), 750000);
  assert.equal(await balance('b-test'), 450000);
  const ledger = await rows('SELECT account_id, direction, amount, balance_after FROM ledger_entries WHERE transfer_id = ? ORDER BY direction', 't-good');
  assert.deepEqual(ledger.map(row => ({ ...row })), [
    { account_id: 'b-test', direction: 'credit', amount: 250000, balance_after: 450000 },
    { account_id: 'a-test', direction: 'debit', amount: 250000, balance_after: 750000 }
  ]);
  const completion = await statement('SELECT completed_at FROM bank_transfers WHERE id = ?', 't-good').first();
  assert.ok(Number.isSafeInteger(completion.completed_at) && completion.completed_at >= now);
  assert.equal(await scalar('SELECT COUNT(*) AS n FROM ledger_entries WHERE created_at = ?', completion.completed_at), 2);
  assert.deepEqual((await rows('SELECT user_id, kind FROM notifications WHERE transfer_id = ? ORDER BY kind', 't-good')).map(r => ({ ...r })),
    [{ user_id: 'u-b', kind: 'credit' }, { user_id: 'u-a', kind: 'debit' }]);
  const event = await statement('SELECT user_id, detail_json FROM audit_events WHERE transfer_id = ?', 't-good').first();
  assert.equal(event.user_id, 'u-a');
  assert.deepEqual(JSON.parse(event.detail_json), { kind: 'transfer', fromAccountId: 'a-test', toAccountId: 'b-test', amount: 250000 });
  await assertBalanced();

  // Repeated completion, including two queued batches, must not post a second pair.
  const once = await snapshot();
  await Promise.all([db.batch([statement("UPDATE bank_transfers SET status = 'completed' WHERE id = 't-good'")]),
    db.batch([statement("UPDATE bank_transfers SET status = 'completed' WHERE id = 't-good'")])]);
  assert.deepEqual(await snapshot(), once);

  // Not enough money: status/snapshot/balances and a prior write in the same batch all roll back.
  await draftStatement('t-poor', 750001).run();
  const beforePoor = await snapshot();
  await assert.rejects(db.batch([
    statement(`INSERT INTO bank_idempotency (scope_id, method, path, request_key, request_body, owner, created_at)
      VALUES ('u-a', 'POST', '/v2/transfers/t-poor/confirm', 'rollback-test', '{}', 'test', ?)`, now),
    completeStatement('t-poor')
  ]), /INSUFFICIENT_BALANCE/);
  assert.deepEqual(await snapshot(), beforePoor);

  // Error at the final audit insert must undo debit, credit, both ledger rows and notifications.
  await draftStatement('t-late').run();
  await run(`INSERT INTO audit_events (id, user_id, kind, detail_json, created_at)
    VALUES ('t-late:completed', 'u-a', 'test.collision', '{}', ?)`, now);
  const beforeLate = await snapshot();
  await assert.rejects(completeStatement('t-late').run(), /UNIQUE constraint failed: audit_events.id/);
  assert.deepEqual(await snapshot(), beforeLate);

  await assert.rejects(run("UPDATE bank_transfers SET status = 'draft' WHERE id = 't-good'"), /INVALID_STATE_TRANSITION/);
  await draftStatement('t-held', 1).run();
  await run("UPDATE bank_transfers SET status = 'held', final_choice = 'hold' WHERE id = 't-held'");
  const heldSnapshot = await snapshot();
  await assert.rejects(completeStatement('t-held').run(), /INVALID_STATE_TRANSITION|IMMUTABLE_TRANSFER/);
  assert.deepEqual(await snapshot(), heldSnapshot);
  await assert.rejects(run("UPDATE bank_transfers SET amount = amount + 1 WHERE id = 't-good'"), /IMMUTABLE_TRANSFER/);
  await assert.rejects(run("UPDATE bank_transfers SET assessment_json = '{}' WHERE id = 't-good'"), /IMMUTABLE_TRANSFER/);
  await assert.rejects(run("UPDATE bank_transfers SET final_choice = 'verified' WHERE id = 't-poor'"), /INVALID_VERIFIED_CHOICE/);
  await assert.rejects(run("UPDATE ledger_entries SET amount = 1 WHERE transfer_id = 't-good'"), /IMMUTABLE_LEDGER/);
  await assert.rejects(run("DELETE FROM ledger_entries WHERE transfer_id = 't-good'"), /IMMUTABLE_LEDGER/);
  await assert.rejects(run("UPDATE audit_events SET kind = 'changed' WHERE transfer_id = 't-good'"), /IMMUTABLE_AUDIT_EVENT/);
  await assert.rejects(run("DELETE FROM audit_events WHERE transfer_id = 't-good'"), /IMMUTABLE_AUDIT_EVENT/);

  // A valid verify -> completed path keeps its original assessment and records the answer.
  await draftStatement('t-verify', 1000).run();
  await run(`UPDATE bank_transfers SET status = 'verify', context_json = ?, features_json = 'null',
    assessment_json = ?, pin_verified_at = ? WHERE id = 't-verify'`, context,
    JSON.stringify({ ...JSON.parse(assessment), action: 'verify' }), now);
  await run("UPDATE bank_transfers SET status = 'completed', final_choice = 'verified', sender_answer = 'yes' WHERE id = 't-verify'");
  assert.equal(await balance('a-test'), 749000);
  assert.equal(await balance('b-test'), 451000);

  // System source may go negative, normal payment accounts may not.
  await db.batch([draftStatement('t-topup', 20000000, 'acc-system-source', 'a-test', 'topup'),
    statement("UPDATE bank_transfers SET status = 'completed' WHERE id = 't-topup'")]);
  assert.equal(await balance('acc-system-source'), -20000000);
  assert.equal(await balance('a-test'), 20749000);
  await assert.rejects(run("UPDATE accounts SET balance = -1 WHERE id = 'a-test'"), /CHECK constraint failed/);
  await assert.rejects(draftStatement('self', 1, 'a-test', 'a-test').run(), /CHECK constraint failed/);
  await assert.rejects(draftStatement('zero', 0).run(), /CHECK constraint failed/);
  await assert.rejects(draftStatement('fraction', 1.5).run(), /CHECK constraint failed/);
  await assert.rejects(draftStatement('missing', 1, 'a-test', 'missing').run(), /INVALID_TRANSFER_ACCOUNTS/);
  await assert.rejects(run(`INSERT INTO users (id, username, display_name, kind, password_hash, pin_hash, created_at)
    VALUES ('dupe', 'SCHEMA_A', 'Tên Thử', 'member', '$test$hash', '$test$hash', ?)`, now), /UNIQUE constraint failed/);
  await assert.rejects(run("INSERT INTO watchlist (account_id,reason,source) VALUES ('a-test', 'Không phải mẫu', 'sandbox-fixture')"), /WATCHLIST_FIXTURE_ONLY/);
  await assertBalanced();
  assert.deepEqual(await rows('PRAGMA foreign_key_check'), []);
  // A2/A5: restriction is mutable; risk is written only on leaving draft, once.
  await run('UPDATE accounts SET restricted_until=? WHERE id=?', now+900000, 'a-test');
  assert.equal(await scalar('SELECT restricted_until AS n FROM accounts WHERE id=?','a-test'),now+900000);
  await run("UPDATE accounts SET restricted_until=NULL WHERE id='a-test'");
  await assert.rejects(run("UPDATE accounts SET restricted_until=-1 WHERE id='a-test'"),/CHECK constraint failed/);
  await assert.rejects(run("UPDATE accounts SET number='990000000036' WHERE id='a-test'"),/IMMUTABLE_ACCOUNT/);
  await draftStatement('t-risk',1).run();
  await assert.rejects(run("UPDATE bank_transfers SET risk_json='{}' WHERE id='t-risk'"),/IMMUTABLE_TRANSFER/);
  await run("UPDATE bank_transfers SET otp_required=1 WHERE id='t-risk'");
  await assert.rejects(run("UPDATE bank_transfers SET otp_required=0 WHERE id='t-risk'"),/IMMUTABLE_TRANSFER/);
  await assert.rejects(run("UPDATE bank_transfers SET status='held',risk_json='broken-json' WHERE id='t-risk'"),/CHECK constraint failed/);
  const risk = JSON.stringify({engineVersion:'schema-test',score:100,action:'hold',reasons:[]});
  await run("UPDATE bank_transfers SET status='held',risk_json=? WHERE id='t-risk'",risk);
  await assert.rejects(run("UPDATE bank_transfers SET risk_json=NULL WHERE id='t-risk'"),/IMMUTABLE_TRANSFER/);
  await assert.rejects(run("UPDATE bank_transfers SET risk_json='{}' WHERE id='t-risk'"),/IMMUTABLE_TRANSFER/);
  await assert.rejects(run("UPDATE bank_transfers SET risk_json='{}' WHERE id='t-held'"),/IMMUTABLE_TRANSFER/);
  await draftStatement('t-risk-verify',1).run();
  await run("UPDATE bank_transfers SET status='verify',risk_json=?,context_json=?,features_json='null',assessment_json=?,pin_verified_at=? WHERE id='t-risk-verify'",risk,context,assessment,now);
  await assert.rejects(run("UPDATE bank_transfers SET risk_json='{}' WHERE id='t-risk-verify'"),/IMMUTABLE_TRANSFER/);
  await assert.rejects(run("UPDATE bank_transfers SET otp_required=1 WHERE id='t-risk-verify'"),/IMMUTABLE_TRANSFER/);
  console.log('PASS restricted_until mutable/validated, risk_json valid/one-shot/immutable and monotonic draft OTP');
  for (const [command,error] of [
    ["DELETE FROM audit_events WHERE user_id='u-a'",/IMMUTABLE_AUDIT_EVENT/],
    ["DELETE FROM ledger_entries WHERE transfer_id='t-good'",/IMMUTABLE_LEDGER/],
    ["DELETE FROM bank_transfers WHERE id='t-good'",/IMMUTABLE_TRANSFER/],
    ["UPDATE accounts SET user_id='usr-system-source' WHERE id='a-test'",/IMMUTABLE_ACCOUNT/],
  ]) {
    await assert.rejects(db.batch([statement('INSERT INTO bank_cleanup (id,now) VALUES (1,?)',now+86400000),statement(command)]),error);
    assert.equal(await scalar('SELECT COUNT(*) AS n FROM bank_cleanup'),0);
  }
  console.log('PASS ngoại lệ cleanup không cho xóa sổ cái/audit còn sống hay đổi chủ tài khoản thành viên');
  console.log('PASS v2 tables, seeds/Luhn, atomic completion, balances, double-entry, duplicate completion, insufficient funds/batch rollback, late audit rollback, states, immutability and system topup');
} finally { db.close(); }

// Upgrade the historical empty marker and reopen without replaying seed or losing v1 data.
const scratch = mkdtempSync(join(tmpdir(), 'nhip-an-schema-'));
try {
  const filename = join(scratch, 'legacy.sqlite');
  const legacy = new DatabaseSync(filename);
  try {
    legacy.exec(readFileSync(new URL('../drizzle/0000_init.sql', import.meta.url), 'utf8'));
    legacy.exec('CREATE TABLE nhipan_schema (version INTEGER)');
    legacy.prepare(`INSERT INTO workspaces (id, token_hash, created_at, expires_at, rate_start)
      VALUES ('legacy', ?, '2026-12-01T00:00:00Z', ?, ?)`).run('a'.repeat(64), now + 86400000, now);
  } finally { legacy.close(); }
  for (let attempt = 0; attempt < 2; attempt++) {
    const upgraded = localDb(filename);
    try {
      assert.equal((await upgraded.prepare("SELECT balance FROM workspaces WHERE id = 'legacy'").first()).balance, 20000000);
      assert.equal((await upgraded.prepare('SELECT COUNT(*) AS n FROM accounts').first()).n, 10);
      assert.deepEqual((await upgraded.prepare('SELECT version FROM nhipan_schema ORDER BY version').all()).results.map(r => r.version), [0, 1, 2, 3]);
    } finally { upgraded.close(); }
  }
  console.log('PASS legacy v1 upgrade and idempotent reopen');
} finally {
  // Only this fresh OS temporary directory, never the workspace or another lane's output.
  const cleanupTarget = resolve(scratch);
  assert.equal(dirname(cleanupTarget), resolve(tmpdir()));
  assert.ok(basename(cleanupTarget).startsWith('nhip-an-schema-'));
  rmSync(cleanupTarget, { recursive: true, force: true });
}
