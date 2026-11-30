import { q, fields, reject, json } from './common.js';

export async function notifications(ctx) {
  const params = ctx.url.searchParams, args = [ctx.user.id];
  for (const key of params.keys()) if (key!=='after' || params.getAll(key).length!==1) reject(400,'Tham số phân trang không hợp lệ.');
  let clause = '';
  if (params.has('after')) {
    let cursor;
    try { cursor=JSON.parse(decodeURIComponent(atob(params.get('after')))); } catch { reject(400,'Con trỏ không hợp lệ.'); }
    if (!cursor || cursor.userId!==ctx.user.id || !Number.isSafeInteger(cursor.at) || cursor.at<0 || typeof cursor.id!=='string' || !cursor.id || cursor.id.length>128) reject(400,'Con trỏ không hợp lệ.');
    clause=' AND (created_at<? OR (created_at=? AND id>?))'; args.push(cursor.at,cursor.at,cursor.id);
  }
  const rows = await ctx.db.batch([
    q(ctx.db,`SELECT * FROM notifications WHERE user_id=?${clause} ORDER BY created_at DESC,id ASC LIMIT 21`,args),
    q(ctx.db,'SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL',[ctx.user.id]),
  ]);
  const page=rows[0].results.slice(0,20), last=page.at(-1);
  return json({notifications:page.map(r=>({id:r.id,kind:r.kind,title:r.title,body:r.body,transferId:r.transfer_id,createdAt:r.created_at,readAt:r.read_at})),
    nextCursor:rows[0].results.length>20 ? btoa(encodeURIComponent(JSON.stringify({userId:ctx.user.id,at:last.created_at,id:last.id}))) : null,unread:rows[1].results[0].n});
}
export async function readNotifications(ctx, write) {
  const all=ctx.body.all===true;
  fields(ctx.body,all?['all']:['ids']);
  const ids=ctx.body.ids;
  if (!all && (!Array.isArray(ids) || ids.length<1 || ids.length>100 || new Set(ids).size!==ids.length || ids.some(v=>typeof v!=='string' || !v || v.length>128))) reject(400,'Cần 1–100 mã thông báo khác nhau hoặc all:true.');
  const clause=all?'':' AND id IN (SELECT value FROM json_each(?))', args=[ctx.user.id,...(all?[]:[JSON.stringify(ids)])];
  if (!all) write.fail(404,'Không tìm thấy thông báo.',`(SELECT COUNT(*) FROM notifications WHERE user_id=?${clause})<>?`,[...args,ids.length]);
  write.mutate(`UPDATE notifications SET read_at=? WHERE read_at IS NULL AND user_id=?${clause}`,[ctx.now,...args]);
  // changes() is read immediately after the guarded UPDATE, within the same batch.
  return write.finish(200,"SELECT json_object('updated',changes(),'unread',(SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NULL))",[ctx.user.id]);
}
