import { q, id, fields, numberInput, reject, json } from './common.js';
import { eligiblePayee, payeeLimit } from './accounts.js';

const select = `SELECT b.*,a.number,a.name FROM beneficiaries b JOIN accounts a ON a.id=b.account_id`;
const view = r => ({id:r.id,accountId:r.account_id,number:r.number,displayName:r.name,nickname:r.nickname,createdAt:r.created_at});
export async function beneficiaries(ctx) {
  const {results} = await q(ctx.db,`${select} WHERE b.user_id=? ORDER BY b.created_at DESC,b.id ASC`,[ctx.user.id]).all();
  return json({beneficiaries:results.map(view)});
}
export async function saveBeneficiary(ctx, write, bid = id()) {
  fields(ctx.body,['toNumber','nickname']);
  numberInput(ctx.body.toNumber);
  const nickname = typeof ctx.body.nickname==='string' ? ctx.body.nickname.trim() : '';
  if (!nickname || [...nickname].length>40) reject(400,'Tên gợi nhớ phải dài 1–40 ký tự.');
  const editing = ctx.request.method==='PATCH', uid = ctx.user.id;
  if (editing && !await q(ctx.db,'SELECT id FROM beneficiaries WHERE id=? AND user_id=?',[bid,uid]).first()) reject(404,'Không tìm thấy người nhận.');
  await payeeLimit(ctx);
  if (editing) write.fail(404,'Không tìm thấy người nhận.','NOT EXISTS(SELECT 1 FROM beneficiaries WHERE id=? AND user_id=?)',[bid,uid]);
  const target = eligiblePayee, args = [ctx.body.toNumber,ctx.now];
  write.fail(404,'Không tìm thấy tài khoản.',`NOT EXISTS(${target})`,args);
  write.fail(409,'Người nhận đã có trong danh bạ.',`EXISTS(SELECT 1 FROM beneficiaries WHERE user_id=? AND account_id=(${target}) AND id<>?)`,[uid,...args,bid]);
  if (editing) write.mutate(`UPDATE beneficiaries SET account_id=(${target}),nickname=? WHERE id=? AND user_id=?`,[...args,nickname,bid,uid]);
  else write.mutate(`INSERT INTO beneficiaries (id,user_id,account_id,nickname,created_at) SELECT ?,?,(${target}),?,? WHERE 1=1`,[bid,uid,...args,nickname,ctx.now]);
  return write.finish(editing?200:201,`SELECT json_object('id',b.id,'accountId',b.account_id,'number',a.number,'displayName',a.name,'nickname',b.nickname,'createdAt',b.created_at) FROM beneficiaries b JOIN accounts a ON a.id=b.account_id WHERE b.id=? AND b.user_id=?`,[bid,uid]);
}
export async function deleteBeneficiary(ctx, write, bid) {
  fields(ctx.body,[]);
  write.fail(404,'Không tìm thấy người nhận.','NOT EXISTS(SELECT 1 FROM beneficiaries WHERE id=? AND user_id=?)',[bid,ctx.user.id]);
  write.mutate('DELETE FROM beneficiaries WHERE id=? AND user_id=?',[bid,ctx.user.id]);
  return write.finish(200,"SELECT json_object('ok',json('true'))");
}
