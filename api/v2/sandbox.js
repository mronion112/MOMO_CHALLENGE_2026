import { q, json, payeeView } from './common.js';
import { otpCode } from './transfers.js';
export async function directory(ctx) {
  const {results} = await q(ctx.db, `SELECT a.*,w.reason FROM accounts a LEFT JOIN watchlist w ON w.account_id=a.id
    WHERE a.id IN ('acc-sample-relative','acc-sample-school','acc-sample-bills','acc-sample-watch-one','acc-sample-watch-two') AND a.kind='payment' AND a.status='active' ORDER BY a.number`).all();
  return json({accounts:results.map(a => ({...payeeView(a),category:a.id.includes('watch-')?'watchlist':a.id.slice('acc-sample-'.length)}))});
}
export async function inbox(ctx) {
  const {results} = await q(ctx.db, `SELECT o.transfer_id,o.expires_at FROM otp_challenges o JOIN bank_transfers t ON t.id=o.transfer_id
    JOIN accounts a ON a.id=t.from_account_id WHERE a.user_id=? AND t.status='draft' AND o.expires_at>? AND o.consumed_at IS NULL AND o.attempts<3 ORDER BY o.expires_at DESC,o.transfer_id`,[ctx.user.id,ctx.now]).all();
  return json({messages:await Promise.all(results.map(async r => ({transferId:r.transfer_id,code:await otpCode(ctx.env,ctx.user.id,r.transfer_id,r.expires_at),expiresAt:r.expires_at})))});
}
