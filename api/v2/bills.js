import { q, json, reject, hmac } from './common.js';

const billerIds=['electric','water','internet','tuition'];
async function billers(ctx) {
  const {results}=await q(ctx.db,"SELECT id,number,name FROM accounts WHERE id IN ('acc-biller-electric','acc-biller-water','acc-biller-internet','acc-biller-tuition') ORDER BY id").all();
  return results.map(r=>({id:r.id.slice('acc-biller-'.length),name:r.name,category:r.id.slice('acc-biller-'.length),accountNumber:r.number}));
}
export async function bills(ctx) {
  const params=ctx.url.searchParams;
  if (ctx.url.pathname.endsWith('/billers')) {
    if (ctx.url.search) reject(400,'Tham số không hợp lệ.');
    return json({billers:await billers(ctx)});
  }
  for (const key of params.keys()) if (!['biller','code'].includes(key) || params.getAll(key).length!==1) reject(400,'Tham số hóa đơn không hợp lệ.');
  const billerId=params.get('biller'),code=params.get('code');
  if (!billerIds.includes(billerId) || !/^\d{6,12}$/.test(code||'')) reject(400,'Chọn đơn vị và nhập mã khách hàng gồm 6–12 chữ số.');
  const digest=await hmac(ctx.env,'sandbox-bill-v1',[billerId,code]);
  // A fixed illustrative billing period keeps the same code deterministic even
  // across month boundaries. No real provider or outstanding bill is consulted.
  return json({billId:billerId+'-'+digest.slice(0,24),biller:(await billers(ctx)).find(b=>b.id===billerId),customerCode:code,
    period:'2026-12',amount:(150+Number.parseInt(digest.slice(0,12),16)%2851)*1000,dueAt:Date.UTC(2026,11,31,16,59,59,999)});
}
