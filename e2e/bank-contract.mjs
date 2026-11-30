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
// C6: envelopes, complete nullable fields, score domains, reviews and audit isolation.
await api.guest();
const queue=await api.cases.list();assert.deepEqual(Object.keys(queue),['cases']);
assert.ok(['verify','hold','block'].every(action=>queue.cases.some(c=>c.risk.action===action)));
assert.deepEqual(queue.cases.map(c=>c.risk.score),[125,100,70]);
const required=['from','to','amount','note','kind','status','finalChoice','senderAnswer','otpRequired','createdAt','completedAt','fromAccountId','toAccountId','context','features','assessment','review','reviewNote','pinVerifiedAt','risk'];
for(const c of queue.cases){
 for(const key of required)assert.ok(Object.hasOwn(c,key),key);
 assert.ok(!Object.hasOwn(c,'timeline'));assert.equal(c.review,null);assert.equal(c.reviewNote,null);
 for(const party of [c.from,c.to]){assert.match(party.number,/^\d{12}$/);let sum=0;[...party.number].reverse().forEach((digit,i)=>{let n=Number(digit);if(i%2){n*=2;if(n>9)n-=9;}sum+=n;});assert.equal(sum%10,0);}
 assert.equal(c.risk.score,c.risk.reasons.reduce((n,r)=>n+r.points,0));assert.ok(c.risk.reasons.every(r=>r.code&&r.text&&Number.isFinite(r.points)));
 assert.ok(c.risk.action==='block'?c.risk.score>=120:c.risk.action==='hold'?c.risk.score>=90&&c.risk.score<120:c.risk.score>=60&&c.risk.score<90);
 const detail=await api.cases.get(c.id);assert.ok(detail.timeline.length>=2);assert.ok(detail.timeline.every((e,i,a)=>!i||e.createdAt>=a[i-1].createdAt));
 const comparison=await api.cases.compare(c.id);assert.deepEqual(comparison.combined,c.assessment);
 for(const name of ['baseline','combined','phase']){const a=comparison[name];assert.ok(['continue','verify'].includes(a.action));assert.ok(a.score===null||a.score>=0&&a.score<=1);assert.ok(a.reasons.length&&a.policyVersion&&a.modelVersion);}
 assert.equal(comparison.explain===null,c.features===null);if(!c.features)assert.deepEqual(comparison.phase,comparison.combined);
 else {assert.ok(comparison.explain.nearest.length);assert.equal(Object.keys(comparison.explain.nearest[0]).length,4);}
}
const selected=queue.cases[0],before=await api.cases.get(selected.id),balanceBefore=(await api.me()).accounts[0].balance;
for(const review of ['checked','follow_up','false_alarm']){
 const note='<script>giữ nguyên văn, không thực thi</script>';
 assert.deepEqual(await api.cases.review(selected.id,{review,note}),{id:selected.id,review,note});
 const after=await api.cases.get(selected.id);assert.equal(after.review,review);assert.equal(after.reviewNote,note);assert.equal(after.status,before.status);assert.deepEqual(after.risk,before.risk);assert.equal(after.timeline.at(-1).kind,'case.reviewed');assert.deepEqual(after.timeline.at(-1).detail,{review,note});
}
assert.equal((await api.cases.get(selected.id)).timeline.length,before.timeline.length+3);assert.equal((await api.me()).accounts[0].balance,balanceBefore);
for(const body of [{review:'',note:''},{review:'checked',note:'a'.repeat(1001)},{review:'checked',note:null}])await assert.rejects(api.cases.review(selected.id,body),e=>e.status===400);
for(const call of [()=>api.cases.get('missing'),()=>api.cases.compare('missing'),()=>api.cases.review('missing',{review:'checked',note:''})])await assert.rejects(call(),e=>e.status===404);
queue.cases[0].risk.score=-1;assert.equal((await api.cases.get(selected.id)).risk.score,125);
await api.logout();for(const call of [()=>api.cases.list(),()=>api.cases.get(selected.id),()=>api.cases.compare(selected.id),()=>api.cases.review(selected.id,{review:'checked',note:''})])await assert.rejects(call(),e=>e.status===401);
await api.guest();assert.equal((await api.cases.get(selected.id)).review,null);
console.log('PASS cases: v2 envelopes, nullable fields, Luhn, three risk levels, comparison, audit, validation, session and immutable snapshots');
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
