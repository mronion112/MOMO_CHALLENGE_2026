import { q, fields, reject, json } from './common.js';
import { evaluate } from '../lib/evaluate.js';
import { explain } from '../../risk/index.js';

export function caseScope(ctx) {
  const params=ctx.url.searchParams;
  for (const key of params.keys()) if (key!=='scope' || params.getAll(key).length!==1) reject(400,'Phạm vi không hợp lệ.');
  const scope=params.get('scope');
  if (scope!==null && scope!=='all') reject(400,'Phạm vi không hợp lệ.');
  const all=scope==='all';
  const analysts=String(ctx.env.ANALYST_USERS || '').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
  if (all && (!ctx.user.username || !analysts.includes(ctx.user.username))) reject(403,'Chỉ chuyên viên được xem tất cả hồ sơ.');
  return all;
}
const select = `SELECT t.*,a.number AS from_number,a.name AS from_name,b.number AS to_number,b.name AS to_name,
  wa.reason AS from_warning,wb.reason AS to_warning FROM bank_transfers t
  JOIN accounts a ON a.id=t.from_account_id JOIN accounts b ON b.id=t.to_account_id
  LEFT JOIN watchlist wa ON wa.account_id=a.id LEFT JOIN watchlist wb ON wb.account_id=b.id`;
const eligible = "t.kind='transfer' AND t.risk_json IS NOT NULL";
const stored = value => value===null ? null : JSON.parse(value);
function view(r, all) {
  const payee=side=>({number:all?'********'+r[side+'_number'].slice(-4):r[side+'_number'],displayName:r[side+'_name'],warning:r[side+'_warning']});
  const risk=stored(r.risk_json);
  return {id:r.id,from:payee('from'),to:payee('to'),fromAccountId:r.from_account_id,toAccountId:r.to_account_id,
    amount:r.amount,note:r.note,kind:r.kind,status:r.status,finalChoice:r.final_choice,senderAnswer:r.sender_answer,
    otpRequired:!!r.otp_required,createdAt:r.created_at,completedAt:r.completed_at,context:stored(r.context_json),features:stored(r.features_json),
    assessment:stored(r.assessment_json),risk:{action:risk.action,score:risk.score,reasons:risk.reasons},review:r.review,reviewNote:r.review_note,pinVerifiedAt:r.pin_verified_at};
}
export async function caseRow(ctx, tid, all) {
  const row=await q(ctx.db,`${select} WHERE ${eligible} AND t.id=?${all?'':' AND a.user_id=?'}`,[tid,...(all?[]:[ctx.user.id])]).first();
  if (!row) reject(404,'Không tìm thấy hồ sơ.');
  return row;
}
export async function cases(ctx, all) {
  const {results}=await q(ctx.db,`${select} WHERE ${eligible}${all?'':' AND a.user_id=?'} ORDER BY json_extract(t.risk_json,'$.score') DESC,t.created_at DESC,t.id ASC`,all?[]:[ctx.user.id]).all();
  return json({cases:results.map(r=>view(r,all))});
}
export async function caseDetail(ctx, row, all) {
  const {results}=await q(ctx.db,'SELECT * FROM audit_events WHERE transfer_id=? ORDER BY created_at ASC,id ASC',[row.id]).all();
  return json({...view(row,all),timeline:results.map(r=>({id:r.id,userId:r.user_id,transferId:r.transfer_id,kind:r.kind,createdAt:r.created_at,detail:stored(r.detail_json)}))});
}
export async function compareCase(ctx, write, row) {
  fields(ctx.body,[]);
  if (row.assessment_json===null) reject(409,'Hồ sơ chưa được đánh giá.');
  const context=stored(row.context_json), features=stored(row.features_json), combined=stored(row.assessment_json);
  const comparison={baseline:evaluate(context,features,'baseline').assessment,combined,
    phase:features!==null && Object.hasOwn(features,'phase') ? evaluate(context,features,'phase').assessment : structuredClone(combined),explain:explain(features)};
  return write.finish(200,'SELECT json(?)',[JSON.stringify(comparison)]);
}
export async function reviewCase(ctx, write, row) {
  fields(ctx.body,['review','note']);
  const {review,note}=ctx.body;
  if (!['checked','follow_up','false_alarm'].includes(review) || typeof note!=='string' || note.length>1000) reject(400,'Nhãn hoặc ghi chú không hợp lệ.');
  write.mutate('UPDATE bank_transfers SET review=?,review_note=? WHERE id=?',[review,note,row.id]);
  write.event(ctx,'case.reviewed',{review,note},row.id);
  return write.finish(200,"SELECT json_object('id',id,'review',review,'note',review_note) FROM bank_transfers WHERE id=?",[row.id]);
}
