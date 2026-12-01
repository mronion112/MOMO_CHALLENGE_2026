import { q, id, fields, numberInput, reject, dayStart, DAY } from './common.js';
import { payeeLimit } from './accounts.js';

export async function report(ctx,write) {
  const {body,user,now}=ctx;
  fields(body,['accountNumber','category'],['note']); numberInput(body.accountNumber);
  if (!['impersonation','investment','job','romance','other'].includes(body.category) || (body.note!==undefined && (typeof body.note!=='string' || body.note.length>1000))) reject(400,'Loại báo cáo không hợp lệ hoặc ghi chú quá 1.000 ký tự.');
  await payeeLimit(ctx);
  const account=await q(ctx.db,"SELECT a.id FROM accounts a JOIN users u ON u.id=a.user_id WHERE a.number=? AND a.kind='payment' AND (u.expires_at IS NULL OR u.expires_at>?)",[body.accountNumber,now]).first();
  if (!account) reject(404,'Không tìm thấy tài khoản.');
  write.fail(409,'Bạn đã báo cáo tài khoản này.','EXISTS(SELECT 1 FROM reports WHERE user_id=? AND account_id=?)',[user.id,account.id]);
  write.fail(429,'Tối đa 10 báo cáo mỗi ngày.','(SELECT COUNT(*) FROM reports WHERE user_id=? AND created_at>=? AND created_at<?)>=10',[user.id,dayStart(now),dayStart(now)+DAY]);
  const rid=id();
  write.mutate('INSERT INTO reports (id,user_id,account_id,category,note,created_at) SELECT ?,?,?,?,?,? WHERE 1=1',[rid,user.id,account.id,body.category,body.note??'',now]);
  write.event(ctx,'report.created',{reportId:rid,accountId:account.id,category:body.category},null);
  return write.finish(201,"SELECT json_object('id',?)",[rid]);
}
