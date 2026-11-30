import { HttpError, reject, json, shape, member, readJSON, checkRequest } from './lib/http.js';
import { Write } from './lib/idempotency.js';
import { evaluate, featuresInput } from './lib/evaluate.js';
import { explain } from '../risk/index.js';

/* Ví thử, không xử lý tiền thật. Binding D1: env.DB.
 * Cookie và dữ liệu hết hạn sau 24 giờ; dọn dữ liệu hết hạn khi tạo phiên mới.
 * Client độc lập, Python chuẩn, chạy trên máy khác với URL của đội:
 *
 * import json, uuid, urllib.request, http.cookiejar
 * base = 'https://YOUR-WORKER.workers.dev'
 * client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
 * def call(path, body=None, key=None):
 *     headers = {'Content-Type': 'application/json'}
 *     if key: headers['Idempotency-Key'] = key
 *     data = None if body is None else json.dumps(body).encode()
 *     with client.open(urllib.request.Request(base + path, data=data, headers=headers)) as r:
 *         return json.load(r)
 * print(call('/v1/session', {}))
 * key = str(uuid.uuid4())
 * draft = call('/v1/transfers', {'recipient': 'friend', 'amount': 100000}, key)
 * assert call('/v1/transfers', {'amount': 100000, 'recipient': 'friend'}, key) == draft
 * key = str(uuid.uuid4())
 * path = '/v1/transfers/' + draft['id'] + '/confirm'
 * result = call(path, {'features': None}, key)
 * assert call(path, {'features': None}, key) == result
 * print(result, call('/v1/cases'))
 */

const DAY = 86400000;
const START_BALANCE = 20000000;
const COOKIE = 'nhip_an_guest';
const RECIPIENTS = ['friend', 'tuition', 'new'];
const REVIEWS = ['checked', 'follow_up', 'false_alarm'];
const statement = (db, sql, args = []) => db.prepare(sql).bind(...args);
const id = () => crypto.randomUUID();
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
}
async function hash(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
function cookieToken(request) {
  const matches = (request.headers.get('Cookie') || '').split(';')
    .map(v => v.trim()).filter(v => v.startsWith(COOKIE + '='));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(COOKIE.length + 1);
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}
function contextInput(value) {
  shape(value, ['newPayee', 'amountBand']);
  if (typeof value.newPayee !== 'boolean') reject(400, 'Ngữ cảnh không hợp lệ.');
  member(value.amountBand, ['low', 'medium', 'high']);
  return value;
}
function walletContext(transfer) {
  return { newPayee: transfer.recipient !== 'friend',
    amountBand: transfer.amount <= 500000 ? 'low' : transfer.amount <= 5000000 ? 'medium' : 'high' };
}
async function authenticate(db, request, now, optional = false) {
  const secret = cookieToken(request);
  if (!secret) {
    if (optional) return null;
    reject(401, 'Phiên không hợp lệ hoặc đã hết hạn.');
  }
  const digest = await hash(secret);
  const workspace = await statement(db, `UPDATE workspaces SET
    rate_count = CASE WHEN rate_start <= ? THEN 1 ELSE rate_count + 1 END,
    rate_start = CASE WHEN rate_start <= ? THEN ? ELSE rate_start END
    WHERE token_hash = ? AND expires_at > ? AND (rate_start <= ? OR rate_count < 120)
    RETURNING id, balance, expires_at`, [now - 60000, now - 60000, now, digest, now, now - 60000]).first();
  if (workspace) return workspace;
  const existing = await statement(db, 'SELECT id FROM workspaces WHERE token_hash = ? AND expires_at > ?', [digest, now]).first();
  if (existing) reject(429, 'Thao tác quá nhanh, vui lòng thử lại sau.');
  if (optional) return null;
  reject(401, 'Phiên không hợp lệ hoặc đã hết hạn.');
}
async function session(db, request, url, body, now) {
  shape(body, []);
  const existing = await authenticate(db, request, now, true);
  if (existing) return json({ balance: existing.balance, workspaceId: existing.id });
  // ponytail: 30 phiên mới mỗi 6 phút cho một IP (300/giờ) để một phòng giám khảo chung NAT không bị chặn.
  // Giữ trần 30 vì CHECK của bảng session_limits; muốn trần khác thì thêm migration đổi CHECK.
  const bucket = Math.floor(now / 360000);
  const bucketKey = await hash((request.headers.get('CF-Connecting-IP') || 'local') + ':' + bucket);
  const allowed = await statement(db, `INSERT INTO session_limits (bucket_key, hits, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket_key) DO UPDATE SET hits = hits + 1 WHERE hits < 30 RETURNING hits`,
    [bucketKey, (bucket + 1) * 360000]).first();
  if (!allowed) reject(429, 'Đã tạo quá nhiều phiên, vui lòng thử lại sau.');
  const secret = token();
  const workspaceId = id();
  await db.batch([
    statement(db, 'DELETE FROM workspaces WHERE expires_at <= ?', [now]),
    statement(db, 'DELETE FROM session_limits WHERE expires_at <= ?', [now]),
    statement(db, `INSERT INTO workspaces (id, token_hash, balance, created_at, expires_at, rate_start, rate_count)
      VALUES (?, ?, ?, ?, ?, ?, 1)`, [workspaceId, await hash(secret), START_BALANCE, new Date(now).toISOString(), now + DAY, now]),
  ]);
  const cookie = `${COOKIE}=${secret}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400; Expires=${new Date(now + DAY).toUTCString()}${url.protocol === 'https:' ? '; Secure' : ''}`;
  return json({ balance: START_BALANCE, workspaceId }, 200, { 'Set-Cookie': cookie });
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const transferRoute = path.match(/^\/v1\/transfers\/([A-Za-z0-9_-]{1,128})\/(confirm|respond)$/);
  const caseRoute = path.match(/^\/v1\/cases\/([A-Za-z0-9_-]{1,128})\/(review|compare)$/);
  const assessmentRoute = path.match(/^\/v1\/assessments\/([A-Za-z0-9_-]{1,128})$/);
  const known = (method === 'POST' && (['/v1/session', '/v1/transfers', '/v1/assessments'].includes(path) || transferRoute || caseRoute)) ||
    (method === 'GET' && (path === '/v1/cases' || assessmentRoute));
  if (!known) reject(404, 'Không tìm thấy đường dẫn.');
  checkRequest(request, url);
  const body = method === 'POST' ? await readJSON(request) : null;
  const db = env.DB;
  const now = Date.now();
  if (path === '/v1/session') return session(db, request, url, body, now);
  const workspace = await authenticate(db, request, now);
  const wid = workspace.id;

  if (method === 'GET' && path === '/v1/cases') {
    const { results } = await statement(db, `SELECT id, recipient, amount, status, context_json, features_json, assessment_json,
      final_choice, review, created_at FROM transfers WHERE workspace_id = ? ORDER BY created_at DESC, id ASC`, [wid]).all();
    // context, features và finalChoice là dữ liệu đã lưu của đúng ca; chỉ đọc, null khi ca chưa được đánh giá.
    const stored = text => text === null ? null : JSON.parse(text);
    return json({ cases: results.map(row => ({ id: row.id, recipient: row.recipient, amount: row.amount,
      status: row.status, context: stored(row.context_json), features: stored(row.features_json),
      assessment: stored(row.assessment_json), finalChoice: row.final_choice,
      review: row.review, createdAt: row.created_at })) });
  }
  if (method === 'GET' && assessmentRoute) {
    const row = await statement(db, 'SELECT id, assessment_json FROM assessments WHERE workspace_id = ? AND id = ?', [wid, assessmentRoute[1]]).first();
    if (!row) reject(404, 'Không tìm thấy đánh giá.');
    return json({ assessmentId: row.id, ...JSON.parse(row.assessment_json) });
  }
  if (caseRoute?.[2] === 'compare') {
    shape(body, []);
    const row = await statement(db, 'SELECT context_json, features_json, assessment_json FROM transfers WHERE workspace_id = ? AND id = ?', [wid, caseRoute[1]]).first();
    if (!row) reject(404, 'Không tìm thấy hồ sơ.');
    if (row.assessment_json === null) reject(409, 'Hồ sơ chưa được đánh giá.');
    const context = JSON.parse(row.context_json);
    const features = JSON.parse(row.features_json);
    // Replay the stored snapshot without normalization or inferred phase data.
    const baseline = evaluate(context, features, 'baseline').assessment;
    // Preserve the decision the sender saw, including earlier policy versions and fallbacks.
    const combined = JSON.parse(row.assessment_json);
    const phase = features !== null && Object.prototype.hasOwnProperty.call(features, 'phase')
      ? evaluate(context, features, 'phase').assessment
      : structuredClone(combined);
    // explain chỉ để chuyên viên đọc; không đổi quyết định đã lưu.
    return json({ baseline, combined, phase, explain: explain(features) });
  }

  const key = request.headers.get('Idempotency-Key');
  if (!key || !/^[\x20-\x7e]{1,128}$/.test(key)) reject(400, 'Thiếu hoặc sai Idempotency-Key.');
  const write = new Write(db, wid, path, key, body, now);
  const previous = write.replay(await write.lookup().first());
  if (previous) return previous;

  if (path === '/v1/transfers') {
    shape(body, ['recipient', 'amount']);
    member(body.recipient, RECIPIENTS);
    if (!Number.isSafeInteger(body.amount) || body.amount <= 0) reject(400, 'Số tiền phải là số nguyên an toàn lớn hơn 0.');
    write.fail(429, 'Đã đạt giới hạn lệnh trong phiên.', '(SELECT COUNT(*) FROM transfers WHERE workspace_id = ?) >= 500', [wid]);
    const transferId = id();
    write.mutate(`INSERT INTO transfers (id, workspace_id, recipient, amount, status, created_at)
      SELECT ?, ?, ?, ?, 'draft', ? WHERE 1 = 1`, [transferId, wid, body.recipient, body.amount, new Date(now).toISOString()]);
    return write.transferResult(transferId, false, 201);
  }
  if (path === '/v1/assessments') {
    shape(body, ['context', 'features']);
    const context = contextInput(body.context);
    const features = featuresInput(body.features);
    const result = evaluate(context, features).assessment;
    write.fail(429, 'Đã đạt giới hạn đánh giá trong phiên.', '(SELECT COUNT(*) FROM assessments WHERE workspace_id = ?) >= 500', [wid]);
    const assessmentId = id();
    write.mutate(`INSERT INTO assessments (id, workspace_id, context_json, features_json, assessment_json, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE 1 = 1`,
      [assessmentId, wid, JSON.stringify(context), JSON.stringify(features), JSON.stringify(result), new Date(now).toISOString()]);
    return write.finish(201, `SELECT json_set(assessment_json, '$.assessmentId', id)
      FROM assessments WHERE workspace_id = ? AND id = ?`, [wid, assessmentId]);
  }
  if (transferRoute?.[2] === 'confirm') {
    shape(body, ['features']);
    const features = featuresInput(body.features);
    const transferId = transferRoute[1];
    const row = await statement(db, 'SELECT recipient, amount, assessment_json FROM transfers WHERE workspace_id = ? AND id = ?', [wid, transferId]).first();
    write.requireTransfer(transferId);
    write.fail(409, 'Lệnh đã dừng trước khi đánh giá.', `EXISTS (SELECT 1 FROM transfers
      WHERE workspace_id = ? AND id = ? AND assessment_json IS NULL AND status <> 'draft')`, [wid, transferId]);
    if (row && row.assessment_json === null) {
      const context = walletContext(row);
      const result = evaluate(context, features);
      const target = result.failed ? 'held' : result.assessment.action === 'continue' ? 'completed' : 'verify';
      if (target === 'completed') {
        write.fail(409, 'Số dư tiền thử không đủ.', `EXISTS (SELECT 1 FROM transfers t JOIN workspaces w ON w.id = t.workspace_id
          WHERE t.workspace_id = ? AND t.id = ? AND t.status = 'draft' AND w.balance < t.amount)`, [wid, transferId]);
      }
      write.mutate(`UPDATE transfers SET status = ?, context_json = ?, features_json = ?, assessment_json = ?
        WHERE workspace_id = ? AND id = ? AND status = 'draft' AND assessment_json IS NULL`,
        [target, JSON.stringify(context), JSON.stringify(features), JSON.stringify(result.assessment), wid, transferId]);
    }
    return write.transferResult(transferId);
  }
  if (transferRoute?.[2] === 'respond') {
    shape(body, ['choice']);
    member(body.choice, ['cancel', 'hold', 'verified']);
    const transferId = transferRoute[1];
    const choice = body.choice;
    const target = { cancel: 'cancelled', hold: 'held', verified: 'completed' }[choice];
    write.requireTransfer(transferId);
    write.fail(409, 'Lựa chọn không phù hợp với trạng thái hiện tại.', `EXISTS (SELECT 1 FROM transfers
      WHERE workspace_id = ? AND id = ? AND NOT (
        (status IN ('draft', 'verify') AND ? IN ('cancel', 'hold')) OR
        (status = 'verify' AND ? = 'verified') OR
        (status IN ('completed', 'held', 'cancelled') AND COALESCE(final_choice = ?, 0))))`,
      [wid, transferId, choice, choice, choice]);
    if (choice === 'verified') {
      write.fail(409, 'Số dư tiền thử không đủ.', `EXISTS (SELECT 1 FROM transfers t JOIN workspaces w ON w.id = t.workspace_id
        WHERE t.workspace_id = ? AND t.id = ? AND t.status = 'verify' AND w.balance < t.amount)`, [wid, transferId]);
    }
    write.mutate(`UPDATE transfers SET status = ?, final_choice = ? WHERE workspace_id = ? AND id = ?
      AND status IN ('draft', 'verify') AND (? <> 'verified' OR status = 'verify')`,
      [target, choice, wid, transferId, choice]);
    return write.transferResult(transferId);
  }
  if (caseRoute?.[2] === 'review') {
    shape(body, ['review']);
    member(body.review, REVIEWS);
    const transferId = caseRoute[1];
    write.requireTransfer(transferId);
    write.mutate('UPDATE transfers SET review = ? WHERE workspace_id = ? AND id = ?', [body.review, wid, transferId]);
    return write.finish(200, `SELECT json_object('id', id, 'review', review) FROM transfers
      WHERE workspace_id = ? AND id = ?`, [wid, transferId]);
  }
  reject(404, 'Không tìm thấy đường dẫn.');
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (error) {
      return json({ error: error instanceof HttpError ? error.message : 'Không thể lưu hoặc đọc dữ liệu, vui lòng thử lại cùng khóa.' },
        error instanceof HttpError ? error.status : 500);
    }
  },
};
