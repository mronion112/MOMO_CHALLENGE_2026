import { reject, json, shape } from '../lib/http.js';
import { Write } from '../lib/idempotency.js';
export { reject, json, shape };
export const DAY = 86400000;
export const q = (db, sql, args = []) => db.prepare(sql).bind(...args);
export const id = () => crypto.randomUUID();
export const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const hash = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
export async function hmac(env, domain, value) {
  if (typeof env.BANK_SECRET !== 'string' || env.BANK_SECRET.length < 32) throw new Error('BANK_SECRET requires at least 32 characters');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.BANK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(JSON.stringify([domain, value])))));
}
export function cookie(request, name) {
  const values = (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).filter(s => s.startsWith(name + '='));
  const value = values.length === 1 ? values[0].slice(name.length + 1) : '';
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export function setCookie(request, name, value, age) {
  const url = new URL(request.url), localHttp = url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  return `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${localHttp ? '' : '; Secure'}`;
}
export function fields(body, required, optional = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || required.some(k => !Object.hasOwn(body, k)) || Object.keys(body).some(k => ![...required, ...optional].includes(k))) reject(400, 'Dữ liệu thiếu trường hoặc có trường không được phép.');
}
export function money(amount) { if (!Number.isSafeInteger(amount) || amount <= 0) reject(400, 'Số tiền phải là số nguyên an toàn lớn hơn 0.'); }
export function pinInput(pin) { if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) reject(400, 'PIN phải gồm 6 chữ số.'); }
export function luhn(number) {
  return /^\d{12}$/.test(number) && [...number].reverse().reduce((sum, d, i) => { const n = Number(d) * (i % 2 ? 2 : 1); return sum + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
}
export function numberInput(number) { if (typeof number !== 'string' || !luhn(number)) reject(400, 'Số tài khoản không hợp lệ.'); }
export function accountNumber() {
  const base = '99' + [...crypto.getRandomValues(new Uint8Array(9))].map(n => n % 10).join('');
  return Array.from({length: 10}, (_, n) => base + n).find(luhn);
}
export const dayStart = now => Math.floor((now + 7 * 3600000) / DAY) * DAY - 7 * 3600000;
export const userView = u => ({ id: u.id, username: u.username, displayName: u.display_name, kind: u.kind, createdAt: u.created_at, expiresAt: u.expires_at });
export const accountView = a => ({ id: a.id, number: a.number, name: a.name, kind: a.kind, balance: a.balance, status: a.status, createdAt: a.created_at, restrictedUntil: a.restricted_until, userLocked: !!a.user_locked });
export const roleOf = (env, username) => username && String(env.ANALYST_USERS || '').split(',').map(s=>s.trim().toLowerCase()).includes(username.toLowerCase()) ? 'analyst' : 'customer';
export const customerRisk = risk => risk ? {action:risk.action,reason:risk.reasons?.[0]?.text ?? null} : null;
export function userLock(write, accountId) {
  write.failJSON(423,"SELECT json_object('error','Bạn đã khóa chuyển tiền.','lockedByUser',json('true'))",[],
    'EXISTS(SELECT 1 FROM accounts WHERE id=? AND user_locked=1)',[accountId]);
}
export const payeeView = a => ({ number: a.number, displayName: a.name, warning: a.reason ?? null });
export function audit(db, userId, kind, now, detail = {}, transferId = null) {
  return q(db, 'INSERT INTO audit_events (id,user_id,transfer_id,kind,detail_json,created_at) VALUES (?,?,?,?,?,?)', [id(), userId, transferId, kind, JSON.stringify(detail), now]);
}
export async function limit(db, key, now, count, window) {
  const row = await q(db, `INSERT INTO auth_throttle (key,fails,window_start) VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET fails=CASE WHEN window_start<=? THEN 1 ELSE fails+1 END,
    window_start=CASE WHEN window_start<=? THEN ? ELSE window_start END
    WHERE window_start<=? OR fails<? RETURNING fails`, [await hash(key), now, now-window, now-window, now, now-window, count]).first();
  if (!row) reject(429, 'Thao tác quá nhanh, vui lòng thử lại sau.');
}
export class BankWrite extends Write {
  constructor(ctx, body) {
    const key = ctx.request.headers.get('Idempotency-Key');
    if (!key || !/^[\x20-\x7e]{1,128}$/.test(key)) reject(400, 'Thiếu hoặc sai Idempotency-Key.');
    super(ctx.db, ctx.user.id, ctx.url.pathname, key, body, ctx.now, { table: 'bank_idempotency', scopeColumn: 'scope_id', method: ctx.request.method, epoch: true });
    this.fail(401,'Phiên không hợp lệ hoặc đã hết hạn.',`NOT EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.user_id=? AND s.expires_at>? AND (u.expires_at IS NULL OR u.expires_at>?))`,[ctx.session.id,ctx.user.id,ctx.now,ctx.now]);
  }
  failJSON(status, sql, args = [], predicate = '1=1', conditions = []) {
    this.operations.push(q(this.db, `UPDATE bank_idempotency SET http_status=?, response=(${sql}) WHERE ${this.where} AND (${predicate})`, [status, ...args, ...this.scope, ...conditions]));
  }
  event(ctx, kind, detail, transferId, predicate = '1=1', args = []) {
    this.mutate(`INSERT INTO audit_events (id,user_id,transfer_id,kind,detail_json,created_at) SELECT ?,?,?,?,?,? WHERE (${predicate})`, [id(), ctx.user.id, transferId, kind, JSON.stringify(detail), ctx.now, ...args]);
  }
}
export async function bankWrite(ctx) {
  if (!ctx.body || typeof ctx.body !== 'object' || Array.isArray(ctx.body)) reject(400, 'Nội dung phải là đối tượng JSON.');
  const body = structuredClone(ctx.body);
  for (const field of ['pin', 'otp', 'password']) if (Object.hasOwn(body, field)) body[field] = await hmac(ctx.env, [ctx.user.id, ctx.request.method, ctx.url.pathname, ctx.request.headers.get('Idempotency-Key'), field], body[field]);
  return new BankWrite(ctx, body);
}
