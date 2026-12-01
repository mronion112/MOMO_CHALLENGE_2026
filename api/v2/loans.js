import { q, id, fields, money, reject, json, userLock } from './common.js';
import { checkPin } from './security.js';

const loanJSON = `json_object('id',l.id,'principal',l.principal,'termMonths',l.term_months,'annualRatePercent',l.annual_rate_percent,
  'monthlyPayment',l.monthly_payment,'outstanding',l.outstanding,'status',l.status,'disbursedAt',l.disbursed_at)`;
const loanView=r=>({id:r.id,principal:r.principal,termMonths:r.term_months,annualRatePercent:r.annual_rate_percent,
  monthlyPayment:r.monthly_payment,outstanding:r.outstanding,status:r.status,disbursedAt:r.disbursed_at});
export async function loanRead(ctx) {
  if (ctx.url.search) reject(400,'Tham số không hợp lệ.');
  const {results}=await q(ctx.db,'SELECT l.* FROM loans l JOIN accounts a ON a.id=l.account_id WHERE a.user_id=? ORDER BY l.disbursed_at DESC,l.id',[ctx.user.id]).all();
  if (ctx.url.pathname.endsWith('/offer')) return json({maxAmount:50000000,minAmount:1000000,terms:[3,6,12],annualRatePercent:12,activeLoan:results.find(r=>r.status==='active')?loanView(results.find(r=>r.status==='active')):null});
  return json({loans:results.map(loanView)});
}
export async function loanWrite(ctx,write,loanId) {
  const {body,user,now,db}=ctx, repay=!!loanId;
  fields(body,repay?['amount','pin']:['amount','termMonths','pin']);money(body.amount);
  if (!repay && (body.amount<1000000 || body.amount>50000000 || ![3,6,12].includes(body.termMonths))) reject(400,'Khoản vay phải từ 1–50 triệu đồng, kỳ hạn 3, 6 hoặc 12 tháng.');
  const account=await q(db,"SELECT * FROM accounts WHERE user_id=? AND kind='payment'",[user.id]).first();
  if (!account) reject(404,'Không tìm thấy tài khoản.');
  if (repay && !await q(db,'SELECT id FROM loans WHERE id=? AND account_id=?',[loanId,account.id]).first()) reject(404,'Không tìm thấy khoản vay.');
  write.fail(409,'Tài khoản đang bị đóng băng.',"EXISTS(SELECT 1 FROM accounts WHERE id=? AND status<>'active')",[account.id]);
  if (repay) {
    userLock(write,account.id);
    write.failJSON(423,"SELECT json_object('error','Tài khoản đang bị hạn chế chuyển tiền.','restrictedUntil',restricted_until) FROM accounts WHERE id=?",[account.id],
      'EXISTS(SELECT 1 FROM accounts WHERE id=? AND restricted_until>?)',[account.id,now]);
    write.fail(409,'Số tiền vượt dư nợ hoặc khoản vay đã đóng.',"NOT EXISTS(SELECT 1 FROM loans WHERE id=? AND account_id=? AND status='active' AND outstanding>=?)",[loanId,account.id,body.amount]);
    write.fail(409,'Số dư tiền thử không đủ.','EXISTS(SELECT 1 FROM accounts WHERE id=? AND balance<?)',[account.id,body.amount]);
  } else write.fail(409,'Bạn đang có một khoản vay chưa trả hết.',"EXISTS(SELECT 1 FROM loans WHERE account_id=? AND status='active')",[account.id]);
  await checkPin(ctx,write);
  const tid=id();
  if (!repay) {
    loanId=id();
    // Illustrative flat interest, fixed at origination; no timers or late fees.
    const outstanding=body.amount+Math.ceil(body.amount*body.termMonths/100), monthly=Math.ceil(outstanding/body.termMonths);
    write.mutate(`INSERT INTO loans (id,account_id,principal,term_months,annual_rate_percent,monthly_payment,outstanding,status,disbursed_at)
      SELECT ?,?,?,?,12,?,?,'active',? WHERE 1=1`,[loanId,account.id,body.amount,body.termMonths,monthly,outstanding,now]);
  }
  write.mutate(`INSERT INTO bank_transfers (id,from_account_id,to_account_id,amount,note,kind,created_at,loan_id)
    SELECT ?,?,?,?,?,?,?,? WHERE 1=1`,[tid,repay?account.id:'acc-system-source',repay?'acc-system-source':account.id,body.amount,repay?'Trả nợ vay mô phỏng':'Giải ngân vay mô phỏng',repay?'transfer':'topup',now,loanId]);
  // Repayment is authenticated with PIN, not a customer-to-customer risk case.
  // Keep the existing transfer-state constraint and store a server-owned marker.
  if (repay) write.mutate(`UPDATE bank_transfers SET status='completed',completed_at=?,pin_verified_at=?,context_json='{}',features_json='null',
    assessment_json='{"action":"continue","coverage":"insufficient","reasons":["Trả nợ vay mô phỏng."],"modelVersion":"loan-v1","policyVersion":"loan-v1","score":null}' WHERE id=? AND status='draft'`,[now,now,tid]);
  else write.mutate("UPDATE bank_transfers SET status='completed',completed_at=? WHERE id=? AND status='draft'",[now,tid]);
  return write.finish(repay?200:201,`SELECT json_object('loan',${loanJSON},'balance',a.balance) FROM loans l JOIN accounts a ON a.id=l.account_id WHERE l.id=?`,[loanId]);
}
