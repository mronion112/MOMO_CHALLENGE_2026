import { q, fields, reject, json, audit, numberInput, DAY } from './common.js';

const actions=['continue','step_up','verify','hold','block'];
export async function consoleRead(ctx) {
  const {db,now,user,url}=ctx, path=url.pathname;
  if (path.endsWith('/summary')) {
    if (url.search) reject(400,'Tham số không hợp lệ.');
    const rows=await db.batch([
      q(db,`SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN status='held' THEN amount ELSE 0 END),0) AS held
        FROM bank_transfers WHERE kind='transfer' AND loan_id IS NULL AND created_at>?`,[now-DAY]),
      q(db,`SELECT json_extract(risk_json,'$.action') AS action,COUNT(*) AS n FROM bank_transfers
        WHERE kind='transfer' AND loan_id IS NULL AND created_at>? AND risk_json IS NOT NULL GROUP BY action`,[now-DAY]),
      q(db,"SELECT COALESCE(SUM(restricted_until>?),0) AS restricted,COALESCE(SUM(status='frozen'),0) AS frozen FROM accounts WHERE kind='payment'",[now]),
      q(db,`SELECT json_extract(r.value,'$.code') AS code,COUNT(*) AS count FROM bank_transfers t,json_each(t.risk_json,'$.reasons') r
        WHERE t.created_at>? GROUP BY code ORDER BY count DESC,code LIMIT 10`,[now-DAY]),
      q(db,"SELECT COUNT(*) AS n FROM audit_events WHERE kind='login_failed' AND created_at>?",[now-DAY]),
      audit(db,user.id,'console.summary',now),
    ]);
    const byAction=Object.fromEntries(actions.map(a=>[a,0]));
    for (const r of rows[1].results) if (actions.includes(r.action)) byAction[r.action]=r.n;
    const total=rows[0].results[0].total, alerts=actions.slice(1).reduce((n,a)=>n+byAction[a],0);
    return json({windowMs:DAY,transfers:{total,byAction},alertsPer1000:total?alerts*1000/total:0,heldAmount:rows[0].results[0].held,
      restrictedAccounts:rows[2].results[0].restricted,frozenAccounts:rows[2].results[0].frozen,topRules:rows[3].results,
      failedLogins:rows[4].results[0].n,generatedAt:now});
  }
  if (path.endsWith('/events')) {
    for (const key of url.searchParams.keys()) if (key!=='after' || url.searchParams.getAll(key).length!==1) reject(400,'Tham số không hợp lệ.');
    let clause='', args=[];
    if (url.searchParams.has('after')) {
      let c;
      try { c=JSON.parse(atob(url.searchParams.get('after'))); } catch { reject(400,'Con trỏ không hợp lệ.'); }
      if (!c || !Number.isSafeInteger(c.at) || c.at<0 || typeof c.id!=='string' || c.id.length>128 || c.userId!==user.id) reject(400,'Con trỏ không hợp lệ.');
      clause='WHERE (e.created_at>? OR (e.created_at=? AND e.id>?))';args=[c.at,c.at,c.id];
    }
    const {results}=await q(db,`SELECT e.id,e.kind,e.created_at,e.transfer_id,u.display_name FROM audit_events e JOIN users u ON u.id=e.user_id
      ${clause} ORDER BY e.created_at DESC,e.id DESC LIMIT 50`,args).all();
    const summaries={registered:'Tạo tài khoản sandbox',login:'Đăng nhập thành công',login_failed:'Đăng nhập không thành công',pin_failed:'Xác nhận PIN không thành công',
      'transfer.completed':'Hoàn tất ghi sổ giao dịch','transfer.responded':'Người gửi phản hồi xác minh',risk_decision:'Đã đánh giá rủi ro',
      'loan.disbursed':'Giải ngân khoản vay mô phỏng','loan.repaid':'Trả nợ khoản vay mô phỏng','report.created':'Tiếp nhận báo cáo lừa đảo',
      'account.locked':'Khách hàng khóa chuyển tiền','account.unlocked':'Khách hàng mở khóa chuyển tiền'};
    const first=results[0];
    await audit(db,user.id,'console.events',now).run();
    return json({events:results.map(r=>({id:r.id,kind:r.kind,at:r.created_at,userDisplayName:r.display_name,transferId:r.transfer_id,
      summary:summaries[r.kind] || (r.kind.startsWith('console.')?'Chuyên viên thao tác giám sát':'Cập nhật bảo mật tài khoản')})),
      cursor:first?btoa(JSON.stringify({userId:user.id,at:first.created_at,id:first.id})):url.searchParams.get('after')});
  }
  if (url.search) reject(400,'Tham số không hợp lệ.');
  const {results}=await q(db,`SELECT w.*,a.number,a.name,(SELECT COUNT(DISTINCT user_id) FROM reports WHERE account_id=a.id) AS reports
    FROM watchlist w JOIN accounts a ON a.id=w.account_id ORDER BY a.number`).all();
  await audit(db,user.id,'console.watchlist',now).run();
  return json({entries:results.map(r=>({accountId:r.account_id,number:r.number,displayName:r.name,reason:r.reason,source:r.source,reports:r.reports}))});
}
function reasonInput(body) {
  if (typeof body.reason!=='string' || !body.reason.trim() || body.reason.trim().length>500) reject(400,'Lý do cần dài 1–500 ký tự.');
  return body.reason.trim();
}
export async function consoleWrite(ctx,write,accountId,action) {
  if (action) {
    fields(ctx.body,action==='freeze'?['reason']:[]);
    const reason=action==='freeze'?reasonInput(ctx.body):null;
    write.fail(404,'Không tìm thấy tài khoản.',"NOT EXISTS(SELECT 1 FROM accounts WHERE id=? AND kind='payment')",[accountId]);
    const status=action==='freeze'?'frozen':'active';
    if (action==='unrestrict') write.mutate('UPDATE accounts SET restricted_until=NULL WHERE id=?',[accountId]);
    else write.mutate('UPDATE accounts SET status=? WHERE id=?',[status,accountId]);
    write.event(ctx,'console.account.'+action,{accountId,...(reason?{reason}:{})},null);
    return write.finish(200,action==='unrestrict'?"SELECT json_object('restrictedUntil',NULL)":"SELECT json_object('status',?)",action==='unrestrict'?[]:[status]);
  }
  if (ctx.request.method==='DELETE') {
    fields(ctx.body,[]);
    write.fail(404,'Không tìm thấy mục cảnh báo.','NOT EXISTS(SELECT 1 FROM watchlist WHERE account_id=?)',[accountId]);
    write.fail(403,'Chỉ gỡ được mục do chuyên viên thêm.',"EXISTS(SELECT 1 FROM watchlist WHERE account_id=? AND source<>'analyst')",[accountId]);
    write.mutate("DELETE FROM watchlist WHERE account_id=? AND source='analyst'",[accountId]);
    write.event(ctx,'console.watchlist.removed',{accountId},null);
    return write.finish(200,"SELECT json_object('ok',json('true'))");
  }
  fields(ctx.body,['accountNumber','reason']); numberInput(ctx.body.accountNumber);
  const reason=reasonInput(ctx.body);
  const row=await q(ctx.db,"SELECT id FROM accounts WHERE number=? AND kind='payment'",[ctx.body.accountNumber]).first();
  if (!row) reject(404,'Không tìm thấy tài khoản.');
  write.fail(409,'Tài khoản đã có trong danh sách cảnh báo.','EXISTS(SELECT 1 FROM watchlist WHERE account_id=?)',[row.id]);
  write.mutate("INSERT INTO watchlist (account_id,reason,source,added_by) SELECT ?,?,'analyst',? WHERE 1=1",[row.id,reason,ctx.user.id]);
  write.event(ctx,'console.watchlist.added',{accountId:row.id,reason},null);
  return write.finish(201,"SELECT json_object('accountId',?,'source','analyst')",[row.id]);
}
