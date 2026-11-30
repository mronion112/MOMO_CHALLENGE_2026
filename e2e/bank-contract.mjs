import assert from 'node:assert/strict';
import * as api from '../web/src/api.js';
await assert.rejects(api.me(),e=>e.status===401);
const start=async(number='0000000202',amount=100000)=>{const s=await api.guest();return api.createTransfer({fromAccountId:s.accounts[0].id,toNumber:number,amount,note:'Thử giao dịch'});};
for(const [action,amount,number]of [['continue',100000,'0000000202'],['step_up',5555555,'0000000202'],['verify',100000,'0000000505'],['hold',7777777,'0000000202'],['block',9999999,'0000000202']]){
 const t=await start(number,amount);let otp;
 if(t.requirements.otp){await api.requestOtp(t.id);otp=(await api.sandbox.otpInbox()).find(o=>o.transferId===t.id).code;}
 await assert.rejects(api.confirmTransfer(t.id,{pin:'000000',otp,features:null}),e=>e.status===401);
 const r=await api.confirmTransfer(t.id,{pin:'123456',otp,features:null});assert.equal(r.risk.action,action);
 if(action==='continue'){assert.equal(r.balance,20000000-amount);assert.equal((await api.confirmTransfer(t.id,{pin:'123456',features:null})).balance,r.balance);}
 else assert.equal(r.balance,20000000);
 if(action==='step_up'){assert.equal(r.requirements.otp,true);await api.requestOtp(t.id);assert.equal((await api.confirmTransfer(t.id,{pin:'123456',otp:'246810',features:null})).status,'completed');}
 if(action==='verify'){assert.equal((await api.respondTransfer(t.id,{choice:'hold',answer:'yes'})).status,'held');assert.equal((await api.respondTransfer(t.id,{choice:'verified',answer:'no'})).status,'held');}
 if(action==='block')assert.ok(r.restrictedUntil>Date.now());
 assert.equal((await api.getTransfer(t.id)).id,t.id);
}
for(const answer of ['yes','unsure','no']){const t=await start('0000000505');await api.requestOtp(t.id);await api.confirmTransfer(t.id,{pin:'123456',otp:'246810',features:null});const r=await api.respondTransfer(t.id,{choice:answer==='no'?'verified':'hold',answer});assert.equal(r.status,answer==='no'?'completed':'held');}
const lostSession=await api.guest();const lost=await api.createTransfer({fromAccountId:lostSession.accounts[0].id,toNumber:'0000000202',amount:100000,note:'MẪU: mất phản hồi'});await assert.rejects(api.confirmTransfer(lost.id,{pin:'123456',features:null}),e=>e.status===503);assert.equal((await api.getTransfer(lost.id)).status,'completed');assert.equal((await api.me()).accounts[0].balance,19900000);
const t=await start('0000000303');assert.equal(t.requirements.otp,true);await assert.rejects(api.confirmTransfer(t.id,{pin:'123456',otp:'000000',features:null}),e=>e.status===401);
const me=await api.me(),id=me.accounts[0].id;const first=await api.entries(id,{}),second=await api.entries(id,{cursor:first.nextCursor});assert.equal(first.entries.length,10);assert.equal(second.entries.length,10);assert.ok(!first.entries.some(a=>second.entries.some(b=>a.id===b.id)));
assert.equal((await api.entries(id,{q:'không có'})).entries.length,0);assert.ok((await api.entries(id,{direction:'debit'})).entries.every(r=>r.direction==='debit'));
const contact=await api.beneficiaries.add({toNumber:'0000000404',nickname:'Hóa đơn'});await assert.rejects(api.beneficiaries.add({toNumber:contact.number,nickname:'Trùng'}),e=>e.status===409);await api.beneficiaries.rename(contact.id,'Điện');await api.beneficiaries.remove(contact.id);
assert.equal((await api.topup({accountId:id,amount:100000})).balance,20100000);await assert.rejects(api.topup({accountId:id,amount:0}),e=>e.status===400);
await api.notifications.markRead({all:true});assert.equal((await api.me()).unread,0);
await assert.rejects(api.changePassword({current:'sai',next:'long-enough-secret'}),e=>e.status===401);await api.changePassword({current:'sample-only-123',next:'long-enough-secret'});await api.changePin({password:'long-enough-secret',nextPin:'654321'});
await api.logoutAll();await assert.rejects(api.me(),e=>e.status===401);await api.login({username:'minh_an',password:'long-enough-secret'});
console.log('PASS mock contract: five actions, OTP, PIN errors, answers, no duplicate debit, pagination, CRUD, topup, notifications, secrets, session');
// Deterministic v1-equivalent clock: no elapsed-time sleeps and no keyboard events.
let now=0;const events=new Map(),store=new Map();
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
globalThis.document={visibilityState:'visible',hasFocus:()=>true,activeElement:null,addEventListener:(k,f)=>events.set(k,f)};
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
Object.defineProperty(globalThis,'performance',{value:{now:()=>now},configurable:true});
globalThis.window={addEventListener:(k,f)=>events.set(k,f)};
const realInterval=globalThis.setInterval;globalThis.setInterval=()=>0;
const tele=await import('../web/src/telemetry.js');globalThis.setInterval=realInterval;assert.equal(tele.features(),null);tele.setEnabled(true);tele.setPhase('amount');tele.startAmount();now=6000;tele.meaningful();tele.setPhase('review');now=8000;tele.setAuxiliary(true);now=12000;tele.setAuxiliary(false);now=15000;tele.editReturn();
assert.deepEqual(tele.features(),{reviewVisibleMs:5000,editReturns:1,hiddenCount:0,hiddenMs:0,phase:{amountVisibleMs:6000,amountPauseCount:1,reviewVisibleMs:5000,reviewPauseCount:0}});
now=16000;document.visibilityState='hidden';events.get('visibilitychange')();now=20000;document.visibilityState='visible';events.get('visibilitychange')();assert.equal(tele.features().hiddenCount,1);assert.equal(tele.features().hiddenMs,4000);assert.equal(tele.features().phase.reviewVisibleMs,6000);tele.setEnabled(false);assert.equal(tele.features(),null);console.log('PASS telemetry: opt-in, v1 visible/auxiliary timing, amount pause, edit count, revocation');
