import './bank-passive.mjs';
import assert from 'node:assert/strict';
import handler from '../api/v2/router.js';
import {localDb} from '../scripts/local-db.mjs';
import * as api from '../web/src/api.js';
import {notificationBody} from '../web/src/format.js';
assert.equal(notificationBody('Đã cộng 20000000 đồng. Số dư: 20123456 đồng.'),'Đã cộng 20.000.000 đồng. Số dư: 20.123.456 đồng.');
assert.equal(notificationBody('999 đồng; 20.000.000 đồng; mã 12345'),'999 đồng; 20.000.000 đồng; mã 12345');

const contractFailures=[];
async function required(name,fn){try{await fn();console.log('PASS '+name);}catch(e){contractFailures.push(name);console.error('FAIL '+name+': '+e.message);}}
async function optional(name,fn){try{await fn();console.log('PASS '+name);}catch(e){if(e.status===404)console.log('SKIP '+name+': backend trả 404, chưa triển khai.');else throw e;}}
const db=localDb(), env={DB:db,BANK_SECRET:crypto.randomUUID()+crypto.randomUUID()};
const originalFetch=globalThis.fetch, originalNow=Date.now, jar=new Map(), requests=[];
let now=originalNow(), fault=null;
Date.now=()=>now;
const tick=(ms=5000)=>{now+=ms;};
globalThis.fetch=async(path,options)=>{
 assert.equal(options.credentials,'same-origin');
 assert.equal(options.headers.Accept,'application/json');
 assert.equal(options.headers['Content-Type'],'application/json');
 if(options.method!=='GET'&&!path.startsWith('/v2/auth/')) assert.ok(options.headers['Idempotency-Key']);
 requests.push({path,...options});
 const response=await handler.fetch(new Request('https://techin.test'+path,{...options,headers:{...options.headers,Origin:'https://techin.test',Cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; ')}}),env);
 for(const cookie of response.headers.getSetCookie()) {
  const [name,value]=cookie.split(';')[0].split('=');
  if(cookie.includes('Max-Age=0')) jar.delete(name); else jar.set(name,value);
 }
 if(fault?.path===path) {const mode=fault.mode;fault=null;if(mode==='network')throw new TypeError('Lost response');return new Response(JSON.stringify({error:'Thử lại cùng khóa.'}),{status:503});}
 return response;
};
const password='mat-khau-rieng-chi-de-thu', pin='285193';
let sequence=0;
async function member(){tick();return api.register({username:'bank_e2e_'+(++sequence),displayName:'Mây Thử',password,pin});}
async function draft(account,toNumber,amount=100000){return api.createTransfer({fromAccountId:account.id,toNumber,amount,note:'Kiểm tra API thật'});}
async function otp(t){tick(1);await api.requestOtp(t.id);return (await api.sandbox.otpInbox()).find(row=>row.transferId===t.id).code;}
const ledgerCount=async id=>db.prepare('SELECT COUNT(*) AS n FROM ledger_entries WHERE transfer_id=?').bind(id).first('n');
try {
 await assert.rejects(api.me(),e=>e.status===401);
 const guest=await api.guest();assert.match(guest.demoPin,/^\d{6}$/);assert.equal(api.demoPin,guest.demoPin);assert.equal((await api.me()).user.kind,'guest');await api.logout();
 const registered=await member();assert.equal(registered.account.balance,20000000);await api.logout();
 await api.login({username:registered.user.username,password});
 const profile=await api.me(), account=profile.accounts[0];assert.equal(account.id,registered.account.id);
 await required('role customer',()=>assert.equal(profile.role,'customer'));
 env.ANALYST_USERS=registered.user.username;await required('role analyst',async()=>assert.equal((await api.me()).role,'analyst'));env.ANALYST_USERS='';
 const directory=await api.sandbox.directory(), relative=directory.find(p=>p.category==='relative'), flagged=directory.find(p=>p.category==='watchlist');
 assert.equal((await api.lookup(relative.number)).displayName,relative.displayName);
 const t=await draft(account,relative.number);assert.equal(t.requirements.otp,true);const code=await otp(t);tick();
 await assert.rejects(api.confirmTransfer(t.id,{pin:'000001',otp:code,features:null}),e=>e.status===401&&e.remainingAttempts===4&&e.message==='PIN không đúng.');
 assert.equal((await api.me()).user.id,profile.user.id);
 const sent=await api.confirmTransfer(t.id,{pin,otp:code,features:null});assert.equal(sent.status,'completed');assert.equal(sent.risk.action,'continue');assert.equal(await ledgerCount(t.id),2);
 assert.equal((await api.me()).accounts[0].balance,19900000);
 const contact=await api.beneficiaries.add({toNumber:relative.number,nickname:'An thân quen'});
 assert.equal((await api.beneficiaries.list())[0].id,contact.id);
 assert.equal((await api.beneficiaries.rename(contact.id,'An Mây')).nickname,'An Mây');
 await assert.rejects(api.beneficiaries.add({toNumber:relative.number,nickname:'Trùng'}),e=>e.status===409);
 await api.beneficiaries.remove(contact.id);assert.deepEqual(await api.beneficiaries.list(),[]);
 const notices=await api.notifications.page();assert.ok(notices.unread>0);assert.ok(notices.notifications.some(n=>n.transferId===t.id));
 const read=await api.notifications.markRead({ids:[notices.notifications[0].id]});assert.equal(read.unread,notices.unread-1);
 assert.equal((await api.notifications.markRead({all:true})).unread,0);assert.equal((await api.me()).unread,0);
 const caseRows=(await api.cases.list()).cases;assert.ok(caseRows.some(c=>c.id===t.id));
 tick();const v=await draft(account,flagged.number), vc=await otp(v);tick();
 const verify=await api.confirmTransfer(v.id,{pin,otp:vc,features:null});assert.equal(verify.risk.action,'verify');
 assert.equal((await api.cases.list()).cases.find(c=>c.id===v.id).status,'verify');
 const held=await api.respondTransfer(v.id,{choice:'hold',answer:'yes'});assert.equal(held.status,'held');assert.equal(await ledgerCount(v.id),0);assert.equal((await api.getTransfer(v.id)).senderAnswer,'yes');
 await assert.rejects(api.requestOtp(v.id),e=>e.status===409&&e.message==='Lệnh không đang chờ OTP.');
 assert.equal((await api.me()).accounts[0].balance,19900000);
 const unfinished=(await api.cases.list()).cases.filter(c=>['held','cancelled','verify'].includes(c.status));assert.ok(unfinished.some(c=>c.id===v.id&&c.status==='held'));assert.ok(!unfinished.some(c=>c.id===t.id));
 const rows=(await api.entries(account.id,{direction:'debit'})).entries;assert.equal(rows.length,1);assert.equal(rows[0].transferId,t.id);assert.equal(rows[0].amount,100000);assert.equal(rows[0].balanceAfter,19900000);
 const topped=await api.topup({accountId:account.id,amount:200000});assert.equal(topped.balance,20100000);assert.equal(await ledgerCount(topped.id),2);
 for(const mode of ['network','503']) {
  const body={accountId:account.id,amount:1234};fault={path:'/v2/topups',mode};
  await assert.rejects(api.topup(body),e=>e.status===(mode==='network'?0:503));
  const before=requests.at(-1);const replay=await api.topup(body);const after=requests.at(-1);
  assert.equal(before.headers['Idempotency-Key'],after.headers['Idempotency-Key']);assert.equal(before.body,after.body);assert.equal(await ledgerCount(replay.id),2);
 }
 assert.equal((await api.me()).accounts[0].balance,20102468);
 tick();const lost=await draft(account,relative.number);tick();const payload={pin,features:null};fault={path:`/v2/transfers/${lost.id}/confirm`,mode:'network'};
 await assert.rejects(api.confirmTransfer(lost.id,payload),e=>e.status===0);const key=requests.at(-1).headers['Idempotency-Key'];assert.equal((await api.confirmTransfer(lost.id,payload)).status,'completed');assert.equal(requests.at(-1).headers['Idempotency-Key'],key);assert.equal(await ledgerCount(lost.id),2);
 await api.changePassword({current:password,next:password+'-moi'});tick();const step=await draft(account,relative.number);assert.equal(step.requirements.otp,false);tick(2000);
 const stepped=await api.confirmTransfer(step.id,{pin,features:null});assert.equal(stepped.status,'completed');assert.equal(stepped.risk.action,'continue');
 // A fresh password change plus three live sessions is enough for step_up: the draft waits for an OTP and only then moves money.
 // Re-login from the same browser replaces its session, so drop the session cookie to act as two more browsers.
 for(let i=0;i<2;i++){jar.delete('techin_session');await api.login({username:registered.user.username,password:password+'-moi'});}tick();
 const many=await draft(account,relative.number);tick(2000);
 const asked=await api.confirmTransfer(many.id,{pin,features:null});assert.equal(asked.status,'draft');assert.equal(asked.risk.action,'step_up');assert.equal(asked.requirements.otp,true);assert.equal(await ledgerCount(many.id),0);
 const mc=await otp(many);tick(2000);assert.equal((await api.confirmTransfer(many.id,{pin,otp:mc,features:null})).status,'completed');assert.equal(await ledgerCount(many.id),2);
 const fast=await member();const h=await draft(fast.account,relative.number),hc=await otp(h);tick(100);assert.equal((await api.confirmTransfer(h.id,{pin,otp:hc,features:null})).risk.action,'hold');
 const b=await draft(fast.account,relative.number),bc=await otp(b);tick(100);const blocked=await api.confirmTransfer(b.id,{pin,otp:bc,features:null});assert.equal(blocked.risk.action,'block');assert.equal(blocked.status,'held');
 await assert.rejects(draft(fast.account,relative.number),e=>e.status===423&&e.restrictedUntil===blocked.restrictedUntil&&api.errorMessage(e).includes('Mở lại lúc'));
 const locked=await member(),lt=await draft(locked.account,relative.number);
 for(let i=1;i<=5;i++)await assert.rejects(api.confirmTransfer(lt.id,{pin:'000001',features:null}),e=>e.status===(i===5?423:401)&&e.remainingAttempts===5-i&&(i<5||e.lockedUntil>now));
 await assert.rejects(api.requestOtp(t.id),e=>e.status===404);
 // Lookups share one per-minute budget with transfer creation and contacts, so earlier drafts count too.
 let limited=null;for(let i=0;i<31&&!limited;i++)await api.lookup(relative.number).catch(e=>{limited=e;});
 assert.ok(limited&&limited.status===429&&api.errorMessage(limited)==='Thao tác quá nhanh');
 assert.deepEqual(await api.beneficiaries.list(),[]);assert.ok(Array.isArray(await api.notifications.list()));assert.ok(Array.isArray((await api.cases.list()).cases));
 // Each service uses a fresh member so negative paths cannot contaminate PIN/risk budgets.
 const phaseMember=await member();
 await required('passive: chấp nhận, lưu nguyên và kiểm khoảng',async()=>{
  const transfer=await draft(phaseMember.account,relative.number),code=await otp(transfer);tick(10000);
  const passive={payeeEntryMs:4000,payeePauseCount:1,payeePasted:0,amountEntryMs:1200};
  const features={reviewVisibleMs:6000,editReturns:0,hiddenCount:0,hiddenMs:0,passive};
  for(const invalid of [{...passive,payeeEntryMs:-1},{...passive,payeeEntryMs:600001},{...passive,payeePauseCount:101},{...passive,payeePasted:2},{...passive,amountEntryMs:'10'}])await assert.rejects(api.confirmTransfer(transfer.id,{pin,otp:code,features:{...features,passive:invalid}}),e=>e.status===400);
  await api.confirmTransfer(transfer.id,{pin,otp:code,features});
  const stored=await db.prepare('SELECT features_json FROM bank_transfers WHERE id=?').bind(transfer.id).first('features_json');assert.deepEqual(JSON.parse(stored).passive,passive);
 });
 await member();
 await optional('sessions/revoke: danh sách, xóa, phiên lạ',async()=>{const {sessions}=await api.sessions();assert.ok(sessions.some(s=>s.current));await assert.rejects(api.revokeSession('missing-session'),e=>e.status===404);const current=sessions.find(s=>s.current);assert.equal((await api.revokeSession(current.id)).ok,true);await assert.rejects(api.me(),e=>e.status===401);});
 const locking=await member();
 await optional('lock/unlock: khóa, chặn chuyển, sai mật khẩu, mở lại',async()=>{const before=await draft(locking.account,relative.number);assert.equal((await api.lockAccount()).userLocked,true);assert.equal((await api.me()).accounts[0].userLocked,true);await assert.rejects(draft(locking.account,relative.number),e=>e.status===423&&e.lockedByUser===true);await assert.rejects(api.confirmTransfer(before.id,{pin,features:null}),e=>e.status===423&&e.lockedByUser===true);await assert.rejects(api.unlockAccount({password:'sai-mat-khau'}),e=>e.status===401);assert.equal((await api.unlockAccount({password})).userLocked,false);assert.ok((await draft(locking.account,relative.number)).id);});
 tick();const demo=await api.guest();
 await optional('unlock guest bằng PIN',async()=>{await api.lockAccount();assert.equal((await api.unlockAccount({pin:demo.demoPin})).userLocked,false);});
 await member();
 await optional('limits: số liệu và lỗi hết phiên',async()=>{const data=await api.limits();for(const key of ['transferPerDay','transferUsedToday','topupPerDay','topupUsedToday','otpFrom','askFrom'])assert.ok(Number.isFinite(data[key])&&data[key]>=0,key);await api.logout();await assert.rejects(api.limits(),e=>e.status===401);});
 const payer=await member();
 await optional('bills: tra cứu tất định, mã sai, thanh toán qua chuyển tiền',async()=>{const {billers}=await api.billers();assert.equal(billers.length,4);const biller=billers[0];await assert.rejects(api.lookupBill(biller.id,'abc'),e=>e.status===400);const bill=await api.lookupBill(biller.id,'123456');assert.deepEqual(await api.lookupBill(biller.id,'123456'),bill);assert.ok(bill.amount>=150000&&bill.amount<=3000000&&bill.amount%1000===0);const transfer=await api.createTransfer({fromAccountId:payer.account.id,toNumber:biller.accountNumber,amount:bill.amount,note:`HD ${bill.billId}`});const code=await otp(transfer);tick(15000);let result=await api.confirmTransfer(transfer.id,{pin,otp:code,features:null});if(result.status==='verify')result=await api.respondTransfer(transfer.id,{choice:'verified',answer:'no'});assert.equal(result.status,'completed');assert.equal(await ledgerCount(transfer.id),2);});
 const borrower=await member();
 await optional('loans: offer/list, giải ngân, PIN sai, trả quá dư nợ, tất toán',async()=>{const offer=await api.loanOffer();assert.ok(offer.maxAmount>=offer.minAmount);assert.deepEqual(offer.terms,[3,6,12]);await assert.rejects(api.borrow({amount:offer.minAmount,termMonths:3,pin:'000001'}),e=>e.status===401);const result=await api.borrow({amount:offer.minAmount,termMonths:3,pin});assert.equal(result.balance,borrower.account.balance+offer.minAmount);assert.ok((await api.loans()).loans.some(l=>l.id===result.loan.id));assert.equal((await api.loanOffer()).activeLoan.id,result.loan.id);await assert.rejects(api.repay(result.loan.id,{amount:result.loan.outstanding+1,pin}),e=>e.status===400||e.status===409);const repaid=await api.repay(result.loan.id,{amount:result.loan.outstanding,pin});assert.equal(repaid.loan.status,'closed');assert.equal(repaid.loan.outstanding,0);assert.equal(repaid.balance,result.balance-result.loan.outstanding);});
 await member();
 await optional('reports: loại sai, báo cáo, trùng lặp',async()=>{await assert.rejects(api.reportAccount({accountNumber:relative.number,category:'invalid'}),e=>e.status===400||e.status===404);const body={accountNumber:relative.number,category:'impersonation',note:'Thông tin mô phỏng'};assert.ok((await api.reportAccount(body)).id);await assert.rejects(api.reportAccount(body),e=>e.status===409);});
 await api.logout();await assert.rejects(api.me(),e=>e.status===401);assert.equal(jar.has('techin_session'),false);
 console.log('PASS API thật: auth/me/lookup/OTP, 5 risk actions, verify yes → held, ledger/topup, retry network/503, PIN lock/429/logout; beneficiaries CRUD, notifications/read, cases phạm vi của tôi.');
 if(contractFailures.length){console.error('Chưa đạt hợp đồng backend: '+contractFailures.join('; '));process.exitCode=1;}
} finally {globalThis.fetch=originalFetch;Date.now=originalNow;db.close();api.clearSession();}
