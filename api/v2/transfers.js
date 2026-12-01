import { q, id, fields, pinInput, numberInput, money, reject, json, payeeView, dayStart, hmac, userLock, customerRisk } from './common.js';
import { ownedAccount, findPayee, payeeLimit } from './accounts.js';
import { verifySecret, needsRehash, hashSecret } from './password.js';
import { validateAssessment } from '../lib/evaluate.js';
import { gatherFacts } from './risk-facts.js';
import { bankFeatures } from './features.js';
import { evaluateRisk } from '../../risk/engine.js';

function restricted(write, accountId, now) {
  userLock(write,accountId);
  write.failJSON(423, "SELECT json_object('error','Tài khoản đang bị hạn chế chuyển tiền.','restrictedUntil',restricted_until) FROM accounts WHERE id=?", [accountId], 'EXISTS(SELECT 1 FROM accounts WHERE id=? AND restricted_until>?)', [accountId,now]);
}
function completionChecks(ctx, write, transferId, state) {
  const predicate = `EXISTS(SELECT 1 FROM bank_transfers t JOIN accounts a ON a.id=t.from_account_id JOIN accounts b ON b.id=t.to_account_id WHERE t.id=? AND t.status=? AND `;
  write.fail(404,'Không tìm thấy tài khoản.',`EXISTS(SELECT 1 FROM bank_transfers t JOIN accounts a ON a.id=t.to_account_id JOIN users u ON u.id=a.user_id WHERE t.id=? AND t.status=? AND (a.status<>'active' OR u.expires_at<=?))`,[transferId,state,ctx.now]);
  write.fail(409,'Tài khoản đang bị đóng băng.', predicate+"(a.status<>'active' OR b.status<>'active'))",[transferId,state]);
  write.fail(409,'Số dư tiền thử không đủ.',predicate+'a.balance<t.amount)',[transferId,state]);
  dailyLimit(ctx,write,transferId,state);
}
function dailyLimit(ctx,write,transferId,state) {
  write.fail(409,'Vượt hạn mức chuyển 200 triệu đồng mỗi ngày.',`EXISTS(SELECT 1 FROM bank_transfers t WHERE t.id=? AND t.status=? AND (SELECT COALESCE(SUM(amount),0) FROM bank_transfers WHERE from_account_id=t.from_account_id AND kind='transfer' AND loan_id IS NULL AND status='completed' AND completed_at>=? AND completed_at<?)+t.amount>200000000)`, [transferId,state,dayStart(ctx.now),dayStart(ctx.now)+86400000]);
}
const draftPredicate = "EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND status='draft')";
async function senderTransfer(ctx, tid) {
  const row = await q(ctx.db, `SELECT t.* FROM bank_transfers t JOIN accounts a ON a.id=t.from_account_id WHERE t.id=? AND a.user_id=? AND t.kind='transfer' AND t.loan_id IS NULL`, [tid,ctx.user.id]).first();
  if (!row) reject(404,'Không tìm thấy hồ sơ.');
  return row;
}
function result(write, tid, risk = null) {
  return write.finish(200, `SELECT json_object('id',t.id,'status',t.status,'balance',a.balance,
    'risk',json(CASE WHEN t.risk_json IS NOT NULL THEN json_object('action',json_extract(t.risk_json,'$.action'),'reason',json_extract(t.risk_json,'$.reasons[0].text')) ELSE ? END),
    'requirements',json_object('pin',json('true'),'otp',json(CASE WHEN t.otp_required=1 THEN 'true' ELSE 'false' END)),
    'restrictedUntil',CASE WHEN a.restricted_until>? THEN a.restricted_until ELSE NULL END)
    FROM bank_transfers t JOIN accounts a ON a.id=t.from_account_id WHERE t.id=?`, [risk ? JSON.stringify(customerRisk(risk)) : null, Date.now(), tid]);
}
export async function create(ctx, write) {
  const {body,db,now} = ctx;
  fields(body,['fromAccountId','toNumber','amount','note']); money(body.amount); numberInput(body.toNumber);
  if (body.amount>200000000) reject(409,'Vượt hạn mức chuyển 200 triệu đồng mỗi ngày.');
  if (typeof body.note !== 'string' || body.note.length > 200) reject(400,'Lời nhắn tối đa 200 ký tự.');
  const account = await ownedAccount(ctx,body.fromAccountId);
  await payeeLimit(ctx);
  const payee = await findPayee(ctx,body.toNumber);
  if (!payee) reject(404,'Không tìm thấy tài khoản.');
  write.fail(404,'Không tìm thấy tài khoản.',"NOT EXISTS(SELECT 1 FROM accounts a JOIN users u ON u.id=a.user_id WHERE a.id=? AND a.status='active' AND (u.expires_at IS NULL OR u.expires_at>?))",[payee.id,now]);
  restricted(write,account.id,now);
  write.fail(409,'Không thể chuyển vào chính tài khoản nguồn.','?=?',[account.id,payee.id]);
  write.fail(409,'Tài khoản đang bị đóng băng.',"EXISTS(SELECT 1 FROM accounts WHERE id IN (?,?) AND status<>'active')",[account.id,payee.id]);
  const tid = id();
  write.mutate(`INSERT INTO bank_transfers (id,from_account_id,to_account_id,amount,note,created_at,otp_required)
    SELECT ?,?,?,?,?,?,CASE WHEN ?>=10000000 OR NOT EXISTS(SELECT 1 FROM bank_transfers WHERE from_account_id=? AND to_account_id=? AND kind='transfer' AND status='completed') THEN 1 ELSE 0 END WHERE 1=1`,
    [tid,account.id,payee.id,body.amount,body.note,now,body.amount,account.id,payee.id]);
  return write.finish(201, `SELECT json_object('id',id,'status',status,'payee',json(?),'requirements',json_object('pin',json('true'),'otp',json(CASE WHEN otp_required=1 THEN 'true' ELSE 'false' END))) FROM bank_transfers WHERE id=?`,[JSON.stringify(payeeView(payee)),tid]);
}
// OTP is regenerated from a keyed PRF and the challenge identity; plaintext is never stored.
export async function otpCode(env, userId, tid, expiresAt) {
  const digest = await hmac(env, 'sandbox-otp-code-v1', [userId,tid,expiresAt]);
  return String(Number.parseInt(digest.slice(0,12),16)%1000000).padStart(6,'0');
}
const otpDigest = (env, tid, code) => hmac(env, 'sandbox-otp-check-v1', [tid,code]);
export async function issueOtp(ctx, write, tid) {
  fields(ctx.body,[]);
  await senderTransfer(ctx,tid);
  write.fail(409,'Lệnh không đang chờ OTP.',"NOT EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND status='draft' AND otp_required=1)",[tid]);
  const previous = await q(ctx.db,'SELECT expires_at FROM otp_challenges WHERE transfer_id=?',[tid]).first();
  write.fail(409,'OTP vừa được cấp ở yêu cầu khác; vui lòng thử lại.', 'COALESCE((SELECT expires_at FROM otp_challenges WHERE transfer_id=?),0)<>?', [tid,previous?.expires_at??0]);
  const expiresAt = ctx.now+120000;
  write.fail(409,'OTP vừa được cấp; vui lòng chờ rồi thử lại với khóa mới.', '?>=?', [previous?.expires_at??0,expiresAt]);
  const code = await otpCode(ctx.env,ctx.user.id,tid,expiresAt);
  write.mutate('DELETE FROM otp_challenges WHERE transfer_id=?',[tid]);
  write.mutate('INSERT INTO otp_challenges (transfer_id,code_hash,expires_at) SELECT ?,?,? WHERE 1=1',[tid,await otpDigest(ctx.env,tid,code),expiresAt]);
  return write.finish(200,'SELECT json_object(\'expiresAt\',expires_at) FROM otp_challenges WHERE transfer_id=?',[tid]);
}
export async function confirm(ctx, write, tid) {
  fields(ctx.body,['pin','features'],['otp']); pinInput(ctx.body.pin);
  if (ctx.body.otp !== undefined && (typeof ctx.body.otp !== 'string' || !/^\d{6}$/.test(ctx.body.otp))) reject(400,'OTP phải gồm 6 chữ số.');
  const features = bankFeatures(ctx.body.features);
  const transfer = await senderTransfer(ctx,tid), {db,user,now} = ctx;
  const account = await ownedAccount(ctx,transfer.from_account_id);
  restricted(write,account.id,now);
  write.fail(409,'Lệnh đã dừng trước khi đánh giá.',"EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND status<>'draft' AND assessment_json IS NULL)",[tid]);
  if (transfer.status !== 'draft') return result(write,tid);
  dailyLimit(ctx,write,tid,'draft');
  write.failJSON(423,"SELECT json_object('error','PIN đang bị khóa tạm.','remainingAttempts',0,'lockedUntil',pin_locked_until) FROM users WHERE id=?",[user.id], 'EXISTS(SELECT 1 FROM users WHERE id=? AND pin_locked_until>?)',[user.id,now]);
  write.fail(409,'PIN vừa thay đổi, vui lòng thử lại với khóa mới.','EXISTS(SELECT 1 FROM users WHERE id=? AND pin_hash<>?)',[user.id,user.pin_hash]);
  if (!await verifySecret(ctx.body.pin,user.pin_hash)) {
    write.mutate(`UPDATE users SET pin_fails=CASE WHEN pin_locked_until IS NOT NULL AND pin_locked_until<=? THEN 1 ELSE MIN(pin_fails+1,5) END,
      pin_locked_until=CASE WHEN pin_locked_until IS NOT NULL AND pin_locked_until<=? THEN NULL WHEN pin_fails>=4 THEN ? ELSE NULL END
      WHERE id=? AND ${draftPredicate}`, [now,now,now+900000,user.id,tid]);
    write.event(ctx,'pin_failed',{},tid,draftPredicate,[tid]);
    write.failJSON(423,"SELECT json_object('error','PIN đang bị khóa tạm.','remainingAttempts',0,'lockedUntil',pin_locked_until) FROM users WHERE id=?",[user.id],`EXISTS(SELECT 1 FROM users WHERE id=? AND pin_fails=5) AND ${draftPredicate}`,[user.id,tid]);
    write.failJSON(401,"SELECT json_object('error','PIN không đúng.','remainingAttempts',5-pin_fails) FROM users WHERE id=?",[user.id],draftPredicate,[tid]);
    return result(write,tid);
  }
  write.mutate(`UPDATE users SET pin_fails=0,pin_locked_until=NULL WHERE id=? AND ${draftPredicate}`,[user.id,tid]);
  // All validity checks are repeated inside the write transaction; stale OTP reads cannot win a race.
  let challenge = null, otpValid = false;
  if (transfer.otp_required || ctx.body.otp !== undefined) {
    challenge = await q(db,'SELECT * FROM otp_challenges WHERE transfer_id=?',[tid]).first();
    const digest = ctx.body.otp === undefined ? null : await otpDigest(ctx.env,tid,ctx.body.otp);
    write.fail(409,'OTP hết hạn, đã dùng hoặc hết lượt; vui lòng xin mã mới.',`${draftPredicate} AND NOT EXISTS(SELECT 1 FROM otp_challenges WHERE transfer_id=? AND expires_at>? AND consumed_at IS NULL AND attempts<3)`,[tid,tid,now]);
    if (!digest) {
      write.fail(401,'Vui lòng nhập OTP.',`${draftPredicate} AND EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND otp_required=1)`,[tid,tid]);
    } else {
      write.mutate(`UPDATE otp_challenges SET attempts=MIN(attempts+1,3) WHERE transfer_id=? AND code_hash<>? AND consumed_at IS NULL AND expires_at>? AND attempts<3 AND ${draftPredicate}`,[tid,digest,now,tid]);
      write.fail(401,'OTP không đúng.',`${draftPredicate} AND EXISTS(SELECT 1 FROM otp_challenges WHERE transfer_id=? AND code_hash<>?)`,[tid,tid,digest]);
    }
    otpValid = !!challenge && digest === challenge.code_hash && challenge.expires_at>now && challenge.consumed_at === null && challenge.attempts<3;
    if (!otpValid) return result(write,tid);
    write.fail(409,'OTP đã thay đổi; vui lòng thử lại.',`${draftPredicate} AND NOT EXISTS(SELECT 1 FROM otp_challenges WHERE transfer_id=? AND code_hash=? AND expires_at=? AND consumed_at IS NULL AND attempts<3)`,[tid,tid,challenge.code_hash,challenge.expires_at]);
  }
  // A concurrent step_up may have upgraded a formerly optional OTP.
  if (!otpValid) write.fail(409,'Lệnh cần OTP; vui lòng xin mã.',`${draftPredicate} AND EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND otp_required=1)`,[tid,tid]);
  let risk, context;
  // Different drafts may read the same history in two sessions. Reject the stale
  // decision inside its batch; the caller can assess again with a fresh key.
  const historySQL = `SELECT json_array(COUNT(*),COALESCE(SUM(status='completed'),0)) FROM bank_transfers WHERE from_account_id=? AND id<>? AND kind='transfer' AND status<>'draft'`;
  const historyArgs = [account.id,tid];
  const history = await q(db,historySQL,historyArgs).first();
  write.fail(409,'Lịch sử giao dịch vừa thay đổi; vui lòng thử lại với khóa mới.',`${draftPredicate} AND ((${historySQL})<>? OR (SELECT balance FROM accounts WHERE id=?)<>?)`,[tid,...historyArgs,Object.values(history)[0],account.id,account.balance]);
  try {
    const facts = await gatherFacts(db,{transfer,account,userId:user.id,session:ctx.session,features,now});
    context = {newPayee:facts.payee.isNew,amountBand:transfer.amount<=500000?'low':transfer.amount<=5000000?'medium':'high',payeeFlagged:facts.payee.flagged};
    risk = evaluateRisk(facts,features);
    if (!['continue','step_up','verify','hold','block'].includes(risk.action) || !Number.isSafeInteger(risk.score) || risk.score<0 || typeof risk.engineVersion!=='string' || !risk.engineVersion.trim() || !Array.isArray(risk.reasons) || !risk.reasons.every(r=>r && typeof r.code==='string' && r.code.length>0 && Number.isFinite(r.points) && r.points>=0 && typeof r.text==='string' && r.text.trim().length>0)) throw new Error('Invalid risk');
    validateAssessment(risk.behavior,features);
  } catch {
    context ??= {newPayee:true,amountBand:transfer.amount<=500000?'low':transfer.amount<=5000000?'medium':'high',payeeFlagged:false};
    risk = {engineVersion:'unavailable',action:'hold',score:null,reasons:[{code:'ENGINE_UNAVAILABLE',points:0,text:'Tạm giữ vì dịch vụ đánh giá chưa khả dụng.'}],behavior:{action:'verify',coverage:'insufficient',score:null,modelVersion:'unavailable',policyVersion:'fallback-v1',reasons:['Tạm giữ vì dịch vụ đánh giá chưa khả dụng.']}};
  }
  const target = risk.action==='continue' || (risk.action==='step_up' && otpValid) ? 'completed' : risk.action==='step_up'?'draft':risk.action==='verify'?'verify':'held';
  if (target === 'completed') completionChecks(ctx,write,tid,'draft');
  if (needsRehash(user.pin_hash,ctx.env)) write.mutate(`UPDATE users SET pin_hash=? WHERE id=? AND pin_hash=? AND ${draftPredicate}`,[await hashSecret(ctx.body.pin,ctx.env),user.id,user.pin_hash,tid]);
  write.event(ctx,'risk_decision',{action:risk.action,score:risk.score,codes:risk.reasons.map(r=>r.code)},tid,draftPredicate,[tid]);
  if (target === 'draft') {
    write.mutate("UPDATE bank_transfers SET otp_required=1 WHERE id=? AND status='draft'",[tid]);
    return result(write,tid,risk);
  }
  if (otpValid) write.mutate(`UPDATE otp_challenges SET consumed_at=? WHERE transfer_id=? AND consumed_at IS NULL AND ${draftPredicate}`,[now,tid,tid]);
  if (risk.action==='block') {
    write.mutate(`UPDATE accounts SET restricted_until=? WHERE id=? AND ${draftPredicate}`,[now+900000,account.id,tid]);
    write.mutate(`INSERT INTO notifications (id,user_id,kind,title,body,transfer_id,created_at) SELECT ?,?,'restricted','Tạm khóa chuyển tiền','Tài khoản tạm hạn chế chuyển tiền trong 15 phút.',?,? WHERE ${draftPredicate}`,[id(),user.id,tid,now,tid]);
  }
  const snapshot = {engineVersion:risk.engineVersion,score:risk.score,action:risk.action,reasons:risk.reasons};
  write.mutate(`UPDATE bank_transfers SET status=?,risk_json=?,assessment_json=?,context_json=?,features_json=?,pin_verified_at=?,completed_at=? WHERE id=? AND status='draft'`,
    [target,JSON.stringify(snapshot),JSON.stringify(risk.behavior),JSON.stringify(context),JSON.stringify(features),now,target==='completed'?now:null,tid]);
  return result(write,tid);
}
export async function respond(ctx, write, tid) {
  fields(ctx.body,['choice'],['answer']);
  const {choice,answer} = ctx.body;
  if (!['cancel','hold','verified'].includes(choice) || (answer !== undefined && !['yes','unsure','no'].includes(answer))) reject(400,'Lựa chọn không hợp lệ.');
  const transfer = await senderTransfer(ctx,tid);
  if (choice==='verified') { restricted(write,transfer.from_account_id,ctx.now); completionChecks(ctx,write,tid,'verify'); }
  write.fail(409,'Lựa chọn không phù hợp với trạng thái hiện tại.',`EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND NOT ((status IN ('draft','verify') AND ? IN ('cancel','hold')) OR (status='verify' AND ?='verified') OR (status IN ('completed','held','cancelled') AND COALESCE(final_choice=?,0))))`,[tid,choice,choice,choice]);
  write.event(ctx,'transfer.responded',{choice,answer:answer??null},tid,"EXISTS(SELECT 1 FROM bank_transfers WHERE id=? AND status IN ('draft','verify'))",[tid]);
  write.mutate(`UPDATE bank_transfers SET status=?,final_choice=?,sender_answer=?,completed_at=? WHERE id=? AND status IN ('draft','verify') AND (?<>'verified' OR status='verify')`,[{cancel:'cancelled',hold:'held',verified:'completed'}[choice],choice,answer??null,choice==='verified'?ctx.now:null,tid,choice]);
  return result(write,tid);
}
export async function getTransfer(ctx, tid) {
  const row = await q(ctx.db, `SELECT t.*,a.number AS from_number,a.name AS from_name,b.number AS to_number,b.name AS to_name,wa.reason AS from_warning,wb.reason AS to_warning
    FROM bank_transfers t JOIN accounts a ON a.id=t.from_account_id JOIN accounts b ON b.id=t.to_account_id
    LEFT JOIN watchlist wa ON wa.account_id=a.id LEFT JOIN watchlist wb ON wb.account_id=b.id WHERE t.id=? AND (a.user_id=? OR b.user_id=?)`,[tid,ctx.user.id,ctx.user.id]).first();
  if (!row) reject(404,'Không tìm thấy hồ sơ.');
  return json({id:row.id,from:{number:row.from_number,displayName:row.from_name,warning:row.from_warning},to:{number:row.to_number,displayName:row.to_name,warning:row.to_warning},amount:row.amount,note:row.note,kind:row.kind,status:row.status,finalChoice:row.final_choice,senderAnswer:row.sender_answer,otpRequired:!!row.otp_required,createdAt:row.created_at,completedAt:row.completed_at,risk:customerRisk(row.risk_json ? JSON.parse(row.risk_json) : null)});
}
