import { q, id, json, reject, fields, money, numberInput, payeeView, dayStart, limit } from './common.js';
import { canonical } from '../lib/idempotency.js';

export async function ownedAccount(ctx, accountId) {
  const account = typeof accountId === 'string' && await q(ctx.db, "SELECT * FROM accounts WHERE id=? AND user_id=? AND kind='payment'", [accountId,ctx.user.id]).first();
  if (!account) reject(404, 'Không tìm thấy tài khoản.');
  return account;
}
export async function lookup(ctx) {
  if ([...ctx.url.searchParams.keys()].some(k => k !== 'number') || ctx.url.searchParams.getAll('number').length !== 1) reject(400, 'Tham số tra cứu không hợp lệ.');
  await payeeLimit(ctx);
  const number = ctx.url.searchParams.get('number'); numberInput(number);
  const row = await findPayee(ctx, number);
  if (!row) reject(404, 'Không tìm thấy tài khoản.');
  return json(payeeView(row));
}
// Share one budget across every endpoint that can reveal whether a payee exists.
export const payeeLimit = ctx => limit(ctx.db, 'lookup:'+ctx.user.id, ctx.now, 30, 60000);
export const eligiblePayee = "SELECT a.id FROM accounts a JOIN users u ON u.id=a.user_id WHERE a.number=? AND a.kind='payment' AND a.status='active' AND (u.expires_at IS NULL OR u.expires_at>?)";
export const findPayee = (ctx, number) => q(ctx.db, `SELECT a.*,w.reason FROM accounts a LEFT JOIN watchlist w ON w.account_id=a.id WHERE a.id IN (${eligiblePayee})`, [number,ctx.now]).first();
export async function entries(ctx, accountId) {
  await ownedAccount(ctx, accountId);
  const params = ctx.url.searchParams, filters = {}, clauses = ['l.account_id=?'], args = [accountId];
  for (const key of params.keys()) if (!['cursor','from','to','direction','min','max','q'].includes(key) || params.getAll(key).length !== 1) reject(400, 'Bộ lọc không hợp lệ.');
  for (const key of ['from','to','min','max']) if (params.has(key)) {
    const value = params.get(key);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) reject(400, 'Bộ lọc số không hợp lệ.');
    filters[key] = Number(value);
    clauses.push(`${['from','to'].includes(key)?'l.created_at':'l.amount'} ${{from:'>=',to:'<',min:'>=',max:'<='}[key]} ?`); args.push(filters[key]);
  }
  if ((filters.from != null && filters.to != null && filters.from > filters.to) || (filters.min != null && filters.max != null && filters.min > filters.max)) reject(400, 'Khoảng lọc không hợp lệ.');
  if (params.has('direction')) {
    filters.direction = params.get('direction');
    if (!['debit','credit'].includes(filters.direction)) reject(400, 'Chiều tiền không hợp lệ.');
    clauses.push('l.direction=?'); args.push(filters.direction);
  }
  if (params.has('q')) {
    filters.q = params.get('q');
    if (filters.q.length > 100) reject(400, 'Từ tìm kiếm quá dài.');
    clauses.push('(instr(lower(a.name),lower(?))>0 OR instr(lower(t.note),lower(?))>0)'); args.push(filters.q,filters.q);
  }
  if (params.has('cursor')) {
    let cursor;
    try { cursor = JSON.parse(decodeURIComponent(atob(params.get('cursor')))); } catch { reject(400, 'Con trỏ không hợp lệ.'); }
    if (!cursor || typeof cursor !== 'object' || cursor.accountId !== accountId || canonical(cursor.filters) !== canonical(filters) || !Number.isSafeInteger(cursor.at) || cursor.at<0 || typeof cursor.id !== 'string') reject(400, 'Con trỏ không khớp bộ lọc.');
    clauses.push('(l.created_at<? OR (l.created_at=? AND l.id>?))'); args.push(cursor.at,cursor.at,cursor.id);
  }
  const {results} = await q(ctx.db, `SELECT l.*,t.note,t.kind,a.number,a.name,w.reason FROM ledger_entries l
    JOIN bank_transfers t ON t.id=l.transfer_id JOIN accounts a ON a.id=CASE WHEN l.direction='debit' THEN t.to_account_id ELSE t.from_account_id END
    LEFT JOIN watchlist w ON w.account_id=a.id WHERE ${clauses.join(' AND ')} ORDER BY l.created_at DESC,l.id ASC LIMIT 21`, args).all();
  const page = results.slice(0,20), last = page.at(-1);
  return json({entries:page.map(r => ({id:r.id,transferId:r.transfer_id,accountId:r.account_id,direction:r.direction,amount:r.amount,balanceAfter:r.balance_after,counterparty:payeeView(r),note:r.note,kind:r.kind,createdAt:r.created_at})),
    nextCursor:results.length > 20 ? btoa(encodeURIComponent(JSON.stringify({accountId, filters, at:last.created_at,id:last.id}))) : null});
}
export async function topup(ctx, write) {
  const {body,db,now} = ctx;
  fields(body,['accountId','amount']); money(body.amount);
  await ownedAccount(ctx,body.accountId);
  const aid = body.accountId, tid = id();
  write.fail(409,'Tối đa 50 triệu đồng mỗi lần nạp.', '? > 50000000', [body.amount]);
  write.fail(409,'Tài khoản đang bị đóng băng.', "EXISTS(SELECT 1 FROM accounts WHERE id=? AND status<>'active')", [aid]);
  write.fail(409,'Vượt hạn mức nạp 200 triệu đồng mỗi ngày.', `(SELECT COALESCE(SUM(amount),0) FROM bank_transfers WHERE to_account_id=? AND kind='topup' AND loan_id IS NULL AND status='completed' AND completed_at>=? AND completed_at<?)+?>200000000`, [aid,dayStart(now),dayStart(now)+86400000,body.amount]);
  write.mutate("INSERT INTO bank_transfers (id,from_account_id,to_account_id,amount,note,kind,created_at) SELECT ?,'acc-system-source',?,?,'Nạp tiền thử','topup',? WHERE 1=1", [tid,aid,body.amount,now]);
  write.mutate("UPDATE bank_transfers SET status='completed',completed_at=? WHERE id=? AND status='draft'", [now,tid]);
  return write.finish(201, `SELECT json_object('id',t.id,'status',t.status,'accountId',a.id,'amount',t.amount,'balance',a.balance,'completedAt',t.completed_at) FROM bank_transfers t JOIN accounts a ON a.id=t.to_account_id WHERE t.id=?`, [tid]);
}
