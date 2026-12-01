import { q, fields, json, reject, dayStart, DAY, pinInput, hash } from './common.js';
import { verifySecret, verifyLoginSecret, iterations } from './password.js';

// Shared by guest unlock and loan PIN authorization; all changes stay gated by
// the idempotency transaction, so retries do not consume attempts twice.
export async function checkPin(ctx,write) {
  const {user,now}=ctx;
  pinInput(ctx.body.pin);
  write.failJSON(423,"SELECT json_object('error','PIN đang bị khóa tạm.','remainingAttempts',0,'lockedUntil',pin_locked_until) FROM users WHERE id=?",[user.id],
    'EXISTS(SELECT 1 FROM users WHERE id=? AND pin_locked_until>?)',[user.id,now]);
  write.fail(409,'PIN vừa thay đổi, vui lòng thử lại.','EXISTS(SELECT 1 FROM users WHERE id=? AND pin_hash<>?)',[user.id,user.pin_hash]);
  if (!await verifySecret(ctx.body.pin,user.pin_hash)) {
    write.mutate(`UPDATE users SET pin_fails=CASE WHEN pin_locked_until IS NOT NULL AND pin_locked_until<=? THEN 1 ELSE MIN(pin_fails+1,5) END,
      pin_locked_until=CASE WHEN pin_locked_until IS NOT NULL AND pin_locked_until<=? THEN NULL WHEN pin_fails>=4 THEN ? ELSE NULL END WHERE id=?`,[now,now,now+900000,user.id]);
    write.event(ctx,'pin_failed',{},null);
    write.failJSON(423,"SELECT json_object('error','PIN đang bị khóa tạm.','remainingAttempts',0,'lockedUntil',pin_locked_until) FROM users WHERE id=?",[user.id],'EXISTS(SELECT 1 FROM users WHERE id=? AND pin_fails=5)',[user.id]);
    write.failJSON(401,"SELECT json_object('error','PIN không đúng.','remainingAttempts',5-pin_fails) FROM users WHERE id=?",[user.id]);
  } else write.mutate('UPDATE users SET pin_fails=0,pin_locked_until=NULL WHERE id=?',[user.id]);
}
export async function securityRead(ctx) {
  if (ctx.url.search) reject(400,'Tham số không hợp lệ.');
  if (ctx.url.pathname.endsWith('/sessions')) {
    const {results}=await q(ctx.db,'SELECT id,created_at,last_seen_at FROM sessions WHERE user_id=? AND expires_at>? AND created_at>? ORDER BY created_at DESC,id',[ctx.user.id,ctx.now,ctx.now-43200000]).all();
    return json({sessions:results.map(r=>({id:r.id,createdAt:r.created_at,lastSeenAt:r.last_seen_at,current:r.id===ctx.session.id}))});
  }
  const totals=await q(ctx.db,`SELECT
    COALESCE(SUM(CASE WHEN t.kind='transfer' AND a.id=t.from_account_id THEN t.amount ELSE 0 END),0) AS outgoing,
    COALESCE(SUM(CASE WHEN t.kind='topup' AND a.id=t.to_account_id THEN t.amount ELSE 0 END),0) AS incoming
    FROM accounts a LEFT JOIN bank_transfers t ON (a.id=t.from_account_id OR a.id=t.to_account_id)
    AND t.status='completed' AND t.loan_id IS NULL AND t.completed_at>=? AND t.completed_at<? WHERE a.user_id=?`,[dayStart(ctx.now),dayStart(ctx.now)+DAY,ctx.user.id]).first();
  return json({transferPerDay:200000000,transferUsedToday:totals.outgoing,topupPerDay:200000000,topupUsedToday:totals.incoming,otpFrom:10000000,askFrom:5000000});
}
export async function securityWrite(ctx,write,sessionId) {
  if (sessionId) {
    fields(ctx.body,[]);
    write.fail(404,'Không tìm thấy phiên.','NOT EXISTS(SELECT 1 FROM sessions WHERE id=? AND user_id=?)',[sessionId,ctx.user.id]);
    write.mutate('DELETE FROM sessions WHERE id=? AND user_id=?',[sessionId,ctx.user.id]);
    write.event(ctx,'session.revoked',{sessionId},null);
    return write.finish(200,"SELECT json_object('ok',json('true'))");
  }
  const unlock=ctx.url.pathname.endsWith('/unlock');
  fields(ctx.body,unlock ? [ctx.user.kind==='guest'?'pin':'password'] : []);
  if (unlock) {
    if (ctx.user.kind==='guest') await checkPin(ctx,write);
    else {
      if (typeof ctx.body.password!=='string' || ctx.body.password.length>256) reject(400,'Mật khẩu không hợp lệ.');
      const {db,user,now}=ctx, key=await hash('login:'+user.username);
      const work=await q(db,"SELECT MAX(CAST(substr(password_hash,length('$pbkdf2-sha256$v=1$i=')+1) AS INTEGER)) AS work FROM users WHERE kind='member'").first('work');
      const valid=await verifyLoginSecret(ctx.body.password,user.password_hash,Math.max(iterations(ctx.env),work||0));
      write.failJSON(423,"SELECT json_object('error','Đăng nhập đang bị khóa tạm.','lockedUntil',locked_until) FROM auth_throttle WHERE key=?",[key],
        'EXISTS(SELECT 1 FROM auth_throttle WHERE key=? AND locked_until>?)',[key,now]);
      write.fail(409,'Thông tin xác thực vừa thay đổi.','EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash<>?)',[user.id,user.password_hash]);
      if (!valid) {
        // INSERT and UPDATE are separately gated in the same transaction. This
        // uses the login key, including concurrent login/unlock attempts.
        write.mutate('INSERT INTO auth_throttle (key,fails,window_start) SELECT ?,0,? WHERE NOT EXISTS(SELECT 1 FROM auth_throttle WHERE key=?)',[key,now,key]);
        write.mutate(`UPDATE auth_throttle SET
          fails=CASE WHEN locked_until IS NOT NULL AND locked_until<=? THEN 1 ELSE MIN(fails+1,5) END,
          window_start=CASE WHEN locked_until IS NOT NULL AND locked_until<=? THEN ? ELSE window_start END,
          locked_until=CASE WHEN locked_until IS NOT NULL AND locked_until<=? THEN NULL WHEN fails>=4 THEN ? ELSE NULL END WHERE key=?`,[now,now,now,now,now+900000,key]);
        write.event(ctx,'login_failed',{},null);
        write.fail(401,'Tên đăng nhập hoặc mật khẩu không đúng.','1=1');
      } else write.mutate('DELETE FROM auth_throttle WHERE key=?',[key]);
    }
  }
  write.mutate('UPDATE accounts SET user_locked=? WHERE user_id=? AND kind=\'payment\'',[unlock?0:1,ctx.user.id]);
  write.event(ctx,unlock?'account.unlocked':'account.locked',{},null);
  return write.finish(200,"SELECT json_object('userLocked',json(?))",[unlock?'false':'true']);
}
