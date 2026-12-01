import { q, fields, reject, json, customerRisk, audit } from './common.js';
import { evaluate } from '../lib/evaluate.js';
import { explain } from '../../risk/index.js';

export function caseScope(ctx) {
  const params=ctx.url.searchParams;
  const list=ctx.url.pathname==='/v2/cases';
  for (const key of params.keys()) if (!(list?['scope','action','status','q','cursor']:['scope']).includes(key) || params.getAll(key).length!==1) reject(400,'Phạm vi không hợp lệ.');
  const scope=params.get('scope');
  if (scope!==null && scope!=='all') reject(400,'Phạm vi không hợp lệ.');
  if ((!list || scope==='all') && ctx.role!=='analyst') reject(403,'Tài khoản này không có quyền giám sát.');
  return scope==='all' || (!list && ctx.role==='analyst');
}
const select = `SELECT t.*,a.number AS from_number,a.name AS from_name,b.number AS to_number,b.name AS to_name,
  wa.reason AS from_warning,wb.reason AS to_warning,a.status AS from_status,b.status AS to_status,wb.account_id AS to_flagged,
  (SELECT COUNT(DISTINCT user_id) FROM reports WHERE account_id=b.id) AS to_reports FROM bank_transfers t
  JOIN accounts a ON a.id=t.from_account_id JOIN accounts b ON b.id=t.to_account_id
  LEFT JOIN watchlist wa ON wa.account_id=a.id LEFT JOIN watchlist wb ON wb.account_id=b.id`;
const eligible = "t.kind='transfer' AND t.risk_json IS NOT NULL";
const stored = value => value===null ? null : JSON.parse(value);
function view(r, all) {
  const payee=side=>({number:all?'********'+r[side+'_number'].slice(-4):r[side+'_number'],displayName:r[side+'_name'],warning:r[side+'_warning'],...(all?{accountId:r[side+'_account_id'],status:r[side+'_status'],...(side==='from'?{}:{flagged:!!r.to_flagged,reports:r.to_reports})}:{})});
  const risk=stored(r.risk_json);
  const publicView={id:r.id,from:payee('from'),to:payee('to'),fromAccountId:r.from_account_id,toAccountId:r.to_account_id,
    amount:r.amount,note:r.note,kind:r.kind,status:r.status,finalChoice:r.final_choice,senderAnswer:r.sender_answer,
    otpRequired:!!r.otp_required,createdAt:r.created_at,completedAt:r.completed_at};
  if (!all) return {...publicView,risk:customerRisk(risk)};
  return {...publicView,context:stored(r.context_json),features:stored(r.features_json),
    assessment:stored(r.assessment_json),risk:{action:risk.action,score:risk.score,reasons:risk.reasons},review:r.review,reviewNote:r.review_note,pinVerifiedAt:r.pin_verified_at};
}
export async function caseRow(ctx, tid, all) {
  const row=await q(ctx.db,`${select} WHERE ${eligible} AND t.id=?${all?'':' AND a.user_id=?'}`,[tid,...(all?[]:[ctx.user.id])]).first();
  if (!row) reject(404,'Không tìm thấy hồ sơ.');
  return row;
}
export async function cases(ctx, all) {
  const clauses=[eligible],args=[],params=ctx.url.searchParams,filters={};
  if (!all) { clauses.push('a.user_id=?');args.push(ctx.user.id); }
  for (const key of ['action','status','q']) if (params.has(key)) {
    const value=params.get(key); filters[key]=value;
    if (key==='action') {
      if (!['continue','step_up','verify','hold','block'].includes(value)) reject(400,'Hành động không hợp lệ.');
      clauses.push("json_extract(t.risk_json,'$.action')=?");args.push(value);
    } else if (key==='status') {
      if (!['draft','verify','completed','held','cancelled'].includes(value)) reject(400,'Trạng thái không hợp lệ.');
      clauses.push('t.status=?');args.push(value);
    } else {
      if (value.length>100) reject(400,'Từ tìm kiếm quá dài.');
      clauses.push('(instr(lower(a.name),lower(?))>0 OR instr(lower(b.name),lower(?))>0 OR instr(a.number,?)>0 OR instr(b.number,?)>0 OR instr(lower(t.note),lower(?))>0 OR t.id=?)');args.push(...Array(6).fill(value));
    }
  }
  if (params.has('cursor')) {
    let c; try { c=JSON.parse(decodeURIComponent(atob(params.get('cursor')))); } catch { reject(400,'Con trỏ không hợp lệ.'); }
    if (!c || c.userId!==ctx.user.id || c.all!==all || JSON.stringify(c.filters)!==JSON.stringify(filters) || !Number.isSafeInteger(c.at) || c.at<0 || (all && !Number.isFinite(c.score)) || typeof c.id!=='string' || c.id.length>128) reject(400,'Con trỏ không khớp bộ lọc.');
    if (all) {
      clauses.push("(COALESCE(json_extract(t.risk_json,'$.score'),-1)<? OR (COALESCE(json_extract(t.risk_json,'$.score'),-1)=? AND (t.created_at<? OR (t.created_at=? AND t.id>?))))");args.push(c.score,c.score,c.at,c.at,c.id);
    } else { clauses.push('(t.created_at<? OR (t.created_at=? AND t.id>?))');args.push(c.at,c.at,c.id); }
  }
  const {results}=await q(ctx.db,`${select} WHERE ${clauses.join(' AND ')} ORDER BY ${all?"COALESCE(json_extract(t.risk_json,'$.score'),-1) DESC,":''}t.created_at DESC,t.id ASC LIMIT 31`,args).all();
  const page=results.slice(0,30),last=page.at(-1);
  if (ctx.role==='analyst') await audit(ctx.db,ctx.user.id,'console.cases',ctx.now).run();
  return json({cases:page.map(r=>view(r,all)),nextCursor:results.length>30?btoa(encodeURIComponent(JSON.stringify({userId:ctx.user.id,all,filters,at:last.created_at,id:last.id,...(all?{score:stored(last.risk_json).score??-1}:{})}))):null});
}
export async function caseDetail(ctx, row, all) {
  const {results}=await q(ctx.db,'SELECT * FROM audit_events WHERE transfer_id=? ORDER BY created_at ASC,id ASC',[row.id]).all();
  await audit(ctx.db,ctx.user.id,'console.case.detail',ctx.now,{},row.id).run();
  return json({...view(row,all),timeline:results.map(r=>({id:r.id,userId:r.user_id,transferId:r.transfer_id,kind:r.kind,createdAt:r.created_at,detail:stored(r.detail_json)}))});
}
export async function compareCase(ctx, write, row) {
  fields(ctx.body,[]);
  if (row.assessment_json===null) reject(409,'Hồ sơ chưa được đánh giá.');
  const context=stored(row.context_json), features=stored(row.features_json), combined=stored(row.assessment_json);
  const comparison={baseline:evaluate(context,features,'baseline').assessment,combined,
    phase:features!==null && Object.hasOwn(features,'phase') ? evaluate(context,features,'phase').assessment : structuredClone(combined),explain:explain(features)};
  write.event(ctx,'console.case.compare',{},row.id);
  return write.finish(200,'SELECT json(?)',[JSON.stringify(comparison)]);
}
export async function reviewCase(ctx, write, row) {
  fields(ctx.body,['review','note']);
  const {review,note}=ctx.body;
  if (!['checked','follow_up','false_alarm'].includes(review) || typeof note!=='string' || note.length>1000) reject(400,'Nhãn hoặc ghi chú không hợp lệ.');
  write.mutate('UPDATE bank_transfers SET review=?,review_note=? WHERE id=?',[review,note,row.id]);
  write.event(ctx,'console.case.reviewed',{review,note},row.id);
  return write.finish(200,"SELECT json_object('id',id,'review',review,'note',review_note) FROM bank_transfers WHERE id=?",[row.id]);
}
