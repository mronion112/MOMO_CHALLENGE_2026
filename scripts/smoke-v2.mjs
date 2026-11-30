import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { localDb } from './local-db.mjs';
import { COMMON_PASSWORDS } from '../api/v2/common-passwords.js';
import { evaluate } from '../api/lib/evaluate.js';
import { explain } from '../risk/index.js';

const db = localDb(), env = { DB:db, BANK_SECRET:crypto.randomUUID()+crypto.randomUUID() };
const url = 'https://nhipan.test', originalNow = Date.now;
// Advance the server clock, not DB timestamps or risk inputs: deterministic TTL/speed tests.
let now = originalNow();
Date.now = () => now;
const tick = ms => { now += ms; };
const sql = (s,...args) => db.prepare(s).bind(...args);
const scalar = (s,...args) => sql(s,...args).first('n');
let nextIp = 0;
const secrets=new Set();
function rememberSecrets(body) {
  for (const field of ['password','pin','otp','current','next','nextPin']) if (typeof body?.[field]==='string') secrets.add(body[field]);
}
function client() {
  const jar = new Map(), ip = '192.0.2.'+(++nextIp);
  const call = async (path, body, expected=200, key=crypto.randomUUID(), headers={}, method=body===undefined?'GET':'POST') => {
    rememberSecrets(body);
    const response = await worker.fetch(new Request(url+'/v2/'+path,{method,headers:{cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),Origin:url,'CF-Connecting-IP':ip,...(body===undefined?{}:{'Content-Type':'application/json','Idempotency-Key':key}),...headers},body:body===undefined?undefined:JSON.stringify(body)}),env);
    for (const cookie of response.headers.getSetCookie()) {
      const [name,value] = cookie.split(';')[0].split('=');
      if (cookie.includes('Max-Age=0')) jar.delete(name); else jar.set(name,value);
      if (value) secrets.add(value);
      assert.ok(cookie.includes('HttpOnly') && cookie.includes('Secure') && cookie.includes('SameSite=Lax'));
    }
    const data = await response.json();
    if (data.demoPin) secrets.add(data.demoPin);
    for (const message of data.messages || []) if (message.code) secrets.add(message.code);
    if (Array.isArray(expected)) {
      assert.ok(expected.includes(response.status),`${path}: ${response.status}`);
      return {status:response.status,data};
    }
    assert.equal(response.status,expected,`${path}: ${JSON.stringify(data)}`);
    return data;
  };
  call.jar=jar; return call;
}
let sequence=0;
const password='mat-khau-rieng-chi-de-thu', pin='285193';
async function member() {
  const c=client(), username='smoke_'+(++sequence);
  c.profile=await c('auth/register',{username,displayName:'Mây Thử',password,pin},201); c.username=username;
  return c;
}
const draft = (c,toNumber,amount=2000000) => c('transfers',{fromAccountId:c.profile.account.id,toNumber,amount,note:'Gửi thử %_'} ,201);
async function code(c,t) {
  tick(1); // distinct challenge identity when a code is reissued
  await c(`transfers/${t.id}/otp`,{});
  return (await c('sandbox/otp-inbox')).messages.find(m=>m.transferId===t.id).code;
}
const confirm = (c,t,otp,expected=200,key) => c(`transfers/${t.id}/confirm`,{pin,features:null,...(otp?{otp}:{})},expected,key);
async function slow(c,to,amount=2000000) {
  const t=await draft(c,to,amount), otp=t.requirements.otp?await code(c,t):undefined;
  tick(4300); const result=await confirm(c,t,otp); return {t,otp,result};
}
const countLedger = t => scalar('SELECT COUNT(*) AS n FROM ledger_entries WHERE transfer_id=?',t.id);
try {
  assert.equal(COMMON_PASSWORDS.size,200);
  const a=await member(), b=await member(), third=await member();
  assert.equal(a.profile.account.balance,20000000);
  assert.ok(a.jar.get('nhip_an_device').length===64);
  assert.notEqual(a.jar.get('nhip_an_device'),b.jar.get('nhip_an_device'));
  const directory=(await a('sandbox/directory')).accounts;
  assert.equal(directory.length,5); assert.equal(directory.filter(r=>r.warning).length,2);
  const relative=directory.find(r=>r.category==='relative').number, flagged=directory.find(r=>r.category==='watchlist').number;
  const privateDraft=await draft(a,relative,1000);
  const privateOtp=await code(a,privateDraft);
  assert.equal((await b('sandbox/otp-inbox')).messages.length,0);
  await b(`transfers/${privateDraft.id}`,undefined,404);
  for (const action of ['otp','confirm','respond']) await b(`transfers/${privateDraft.id}/${action}`,action==='confirm'?{pin,features:null,otp:privateOtp}:action==='respond'?{choice:'hold'}:{},404);
  await b(`accounts/${a.profile.account.id}/entries`,undefined,404);
  await b('topups',{accountId:a.profile.account.id,amount:1000},404);
  await a(`transfers/${privateDraft.id}/respond`,{choice:'cancel'});
  await confirm(a,privateDraft,privateOtp,409);
  assert.equal(await countLedger(privateDraft),0);
  tick(5000);
  const sent=await slow(a,b.profile.account.number);
  assert.equal(sent.result.status,'completed'); assert.equal(sent.result.risk.action,'continue');
  assert.equal(sent.result.balance,18000000);
  assert.equal((await b('me')).accounts[0].balance,22000000);
  assert.equal((await b(`transfers/${sent.t.id}`)).amount,2000000);
  await third(`transfers/${sent.t.id}`,undefined,404);
  const returned=await slow(b,a.profile.account.number,100000);
  assert.equal(returned.result.status,'completed');
  assert.equal((await a('me')).accounts[0].balance,18100000);
  assert.equal((await b('me')).accounts[0].balance,21900000);
  for (const [c,direction] of [[a,'debit'],[b,'credit']]) {
    const rows=(await c(`accounts/${c.profile.account.id}/entries?direction=${direction}&min=2000000&max=2000000&from=${now-60000}&to=${now+1}&q=%25_`)).entries;
    assert.equal(rows.length,1); assert.equal(rows[0].transferId,sent.t.id); assert.equal(rows[0].amount,2000000);
  }
  console.log('PASS đăng ký, cookie thiết bị, cách ly, OTP riêng, hai chiều và sao kê đủ bộ lọc');

  const concurrent=await draft(a,b.profile.account.number,10000); tick(5000);
  const results=await Promise.all([confirm(a,concurrent),confirm(a,concurrent)]);
  assert.ok(results.every(r=>r.status==='completed')); assert.equal(await countLedger(concurrent),2);
  assert.equal(await scalar("SELECT COUNT(*) AS n FROM audit_events WHERE transfer_id=? AND kind='risk_decision'",concurrent.id),1);
  const key=crypto.randomUUID(), body={fromAccountId:a.profile.account.id,toNumber:relative,amount:1234,note:''};
  const idem=await a('transfers',body,201,key);
  assert.deepEqual(await a('transfers',{...body},201,key),idem);
  await a('transfers',{...body,amount:1235},409,key);
  await a(`transfers/${idem.id}/respond`,{choice:'verified'},409);
  await a(`transfers/${idem.id}/respond`,{choice:'hold',answer:'unsure'});
  await a(`transfers/${idem.id}/respond`,{choice:'cancel'},409);
  await confirm(a,idem,undefined,409);
  assert.equal(await countLedger(idem),0);
  console.log('PASS hai confirm song song, audit một lần, chống lặp và trạng thái cuối');

  const pins=await member(), p=await draft(pins,relative,1000), pkey=crypto.randomUUID();
  const failBody={pin:'000001',features:null};
  const first=await pins(`transfers/${p.id}/confirm`,failBody,401,pkey);
  assert.equal(first.remainingAttempts,4);
  assert.deepEqual(await pins(`transfers/${p.id}/confirm`,failBody,401,pkey),first);
  for (let i=2;i<=5;i++) {
    const failure=await pins(`transfers/${p.id}/confirm`,failBody,i===5?423:401);
    assert.equal(failure.remainingAttempts,5-i);
  }
  await confirm(pins,p,undefined,423);
  assert.equal(await scalar("SELECT COUNT(*) AS n FROM audit_events WHERE transfer_id=? AND kind='pin_failed'",p.id),5);
  assert.equal(await countLedger(p),0);
  const otpUser=await member(), o=await draft(otpUser,relative,1000), oldCode=await code(otpUser,o);
  await otpUser(`transfers/${o.id}/otp`,{},409); // same millisecond cannot reuse a challenge identity
  const wrong=oldCode==='000000'?'000001':'000000';
  const okey=crypto.randomUUID();
  await confirm(otpUser,o,wrong,401,okey); await confirm(otpUser,o,wrong,401,okey);
  assert.equal(await scalar('SELECT attempts AS n FROM otp_challenges WHERE transfer_id=?',o.id),1);
  await confirm(otpUser,o,wrong,401); await confirm(otpUser,o,wrong,401);
  await confirm(otpUser,o,oldCode,409);
  assert.equal((await otpUser('sandbox/otp-inbox')).messages.length,0);
  const expired=await code(otpUser,o); tick(120001);
  await confirm(otpUser,o,expired,409);
  const fresh=await code(otpUser,o); tick(2000);
  const finished=await confirm(otpUser,o,fresh); assert.equal(finished.status,'completed');
  assert.equal((await otpUser('sandbox/otp-inbox')).messages.length,0);
  await otpUser(`transfers/${o.id}/otp`,{},409);
  assert.equal((await confirm(otpUser,o,fresh)).status,'completed'); assert.equal(await countLedger(o),2);
  const other=await draft(otpUser,relative,10000000); await code(otpUser,other);
  await confirm(otpUser,other,fresh,401);
  console.log('PASS PIN 5 lần khóa; OTP sai, hết lượt, hết hạn, dùng lại/cross-transfer và retry không tăng bộ đếm');

  const watch=await member(), verification=await slow(watch,flagged,10000);
  assert.equal(verification.result.status,'verify'); assert.equal(verification.result.risk.action,'verify'); assert.equal(await countLedger(verification.t),0);
  assert.ok(verification.result.risk.reasons.some(r=>r.code==='PAYEE_FLAGGED'));
  await watch(`transfers/${verification.t.id}/respond`,{choice:'verified',answer:'yes'});
  assert.equal(await countLedger(verification.t),2);
  assert.equal((await watch(`transfers/${verification.t.id}`)).senderAnswer,'yes');
  const bot=await member(), fast=await draft(bot,relative,1000), fastCode=await code(bot,fast);
  tick(100); const hold=await confirm(bot,fast,fastCode);
  assert.equal(hold.status,'held'); assert.equal(hold.risk.action,'hold'); assert.equal(await countLedger(fast),0);
  const again=await draft(bot,relative,1000), againCode=await code(bot,again); tick(100);
  const block=await confirm(bot,again,againCode);
  assert.equal(block.status,'held'); assert.equal(block.risk.action,'block'); assert.equal(block.restrictedUntil,now+900000);
  assert.equal(await countLedger(again),0);
  await draftBlocked();
  async function draftBlocked() {
    const blocked=await bot('transfers',{fromAccountId:bot.profile.account.id,toNumber:relative,amount:1000,note:''},423);
    assert.equal(blocked.restrictedUntil,block.restrictedUntil);
  }
  await confirm(bot,fast,fastCode,423);
  const step=await member(); await slow(step,relative,1000); tick(5000);
  await step('me/password',{current:password,next:'mat-khau-thay-doi-de-thu'});
  const stepping=await draft(step,relative,1000); assert.equal(stepping.requirements.otp,false); tick(2000);
  const stepResult=await confirm(step,stepping);
  assert.equal(stepResult.status,'draft'); assert.equal(stepResult.risk.action,'step_up'); assert.equal(stepResult.requirements.otp,true);
  assert.equal(await countLedger(stepping),0);
  assert.equal(await scalar('SELECT risk_json AS n FROM bank_transfers WHERE id=?',stepping.id),null);
  const stepCode=await code(step,stepping); tick(2000);
  const stepped=await confirm(step,stepping,stepCode);
  assert.equal(stepped.status,'completed'); assert.equal(stepped.risk.action,'step_up');
  assert.equal(await countLedger(stepping),2);
  console.log('PASS đủ continue / step_up / verify / hold / block, block khóa create và confirm');

  const patch=(c,path,body,status=200,key) => c(path,body,status,key,{},'PATCH');
  const remove=(c,path,status=200,key) => c(path,{},status,key,{},'DELETE');
  const beneficiaryBody={toNumber:relative,nickname:'  Người thân  '}, beneficiaryKey=crypto.randomUUID();
  const beneficiary=await a('beneficiaries',beneficiaryBody,201,beneficiaryKey);
  assert.equal(beneficiary.nickname,'Người thân');
  assert.deepEqual(await a('beneficiaries',beneficiaryBody,201,beneficiaryKey),beneficiary);
  await a('beneficiaries',beneficiaryBody,409);
  assert.deepEqual((await b('beneficiaries')).beneficiaries,[]);
  await patch(b,`beneficiaries/${beneficiary.id}`,beneficiaryBody,404);
  await remove(b,`beneficiaries/${beneficiary.id}`,404);
  assert.equal((await a('beneficiaries')).beneficiaries[0].id,beneficiary.id);
  await a('beneficiaries',{...beneficiaryBody,nickname:' '},400);
  await a('beneficiaries',{...beneficiaryBody,nickname:'x'.repeat(41)},400);
  await a('beneficiaries',{...beneficiaryBody,toNumber:'123'},400);
  const duplicates=await Promise.all([a('beneficiaries',{toNumber:flagged,nickname:'Cảnh báo'},[201,409]),a('beneficiaries',{toNumber:flagged,nickname:'Cảnh báo'},[201,409])]);
  assert.deepEqual(duplicates.map(r=>r.status).sort(),[201,409]);
  const flaggedBeneficiary=duplicates.find(r=>r.status===201).data;
  await patch(a,`beneficiaries/${beneficiary.id}`,{toNumber:flagged,nickname:'Trùng'},409);
  const editKey=crypto.randomUUID(), editBody={toNumber:b.profile.account.number,nickname:'Bạn'};
  const edited=await patch(a,`beneficiaries/${beneficiary.id}`,editBody,200,editKey);
  assert.equal(edited.number,b.profile.account.number); assert.equal(edited.createdAt,beneficiary.createdAt);
  assert.deepEqual(await patch(a,`beneficiaries/${beneficiary.id}`,editBody,200,editKey),edited);
  await a(`beneficiaries/${beneficiary.id}`,editBody,400,undefined,{'Idempotency-Key':''},'PATCH');
  await a(`beneficiaries/${beneficiary.id}`,{},400,undefined,{'Idempotency-Key':''},'DELETE');
  const deleteKey=crypto.randomUUID();
  await remove(a,`beneficiaries/${beneficiary.id}`,200,deleteKey);
  await remove(a,`beneficiaries/${beneficiary.id}`,200,deleteKey);
  await remove(a,`beneficiaries/${beneficiary.id}`,404);
  assert.deepEqual((await a('beneficiaries')).beneficiaries.map(r=>r.id),[flaggedBeneficiary.id]);

  // Every :id route: B is neither owner nor an authorized analyst. A transfer's
  // recipient may read its public detail, but cannot access its internal case.
  await b(`cases/${sent.t.id}`,undefined,404);
  await b(`cases/${sent.t.id}/compare`,{},404);
  await b(`cases/${sent.t.id}/review`,{review:'checked',note:''},404);
  await b('cases?scope=all',undefined,403);
  for (const suffix of ['', '/compare','/review']) {
    await b(`cases/${sent.t.id}${suffix}?scope=all`,suffix==='/compare'?{}:suffix==='/review'?{review:'checked',note:''}:undefined,403);
  }
  assert.deepEqual((await a('cases')).cases.map(r=>r.id).sort(),[sent.t.id,concurrent.id].sort());
  await a(`cases/${privateDraft.id}`,undefined,404);
  const ownCase=await a(`cases/${sent.t.id}`);
  assert.deepEqual(ownCase.risk,sent.result.risk); assert.equal(ownCase.from.number,a.profile.account.number);
  assert.equal(ownCase.to.number,b.profile.account.number); assert.equal(ownCase.amount,2000000);
  assert.equal(ownCase.features,null); assert.equal(ownCase.context.newPayee,true);
  const reviewedBefore=await sql('SELECT * FROM bank_transfers WHERE id=?',verification.t.id).first();
  const ledgerBefore=(await sql('SELECT * FROM ledger_entries ORDER BY id').all()).results;
  const balancesBefore=(await sql('SELECT id,balance FROM accounts ORDER BY id').all()).results;
  const reviewKey=crypto.randomUUID(), reviewBody={review:'follow_up',note:'Kiểm tra với người gửi'};
  const reviewed=await watch(`cases/${verification.t.id}/review`,reviewBody,200,reviewKey);
  assert.deepEqual(await watch(`cases/${verification.t.id}/review`,reviewBody,200,reviewKey),reviewed);
  assert.equal(await scalar("SELECT COUNT(*) AS n FROM audit_events WHERE transfer_id=? AND kind='case.reviewed'",verification.t.id),1);
  await watch(`cases/${verification.t.id}/review`,{review:'checked',note:''});
  await watch(`cases/${verification.t.id}/review`,{review:'unknown',note:''},400);
  await watch(`cases/${verification.t.id}/review`,{review:'checked',note:'x'.repeat(1001)},400);
  const detail=await watch(`cases/${verification.t.id}`);
  assert.equal(detail.review,'checked'); assert.equal(detail.reviewNote,'');
  assert.equal(detail.senderAnswer,'yes'); assert.equal(detail.finalChoice,'verified');
  assert.equal(detail.timeline.filter(e=>e.kind==='case.reviewed').length,2);
  assert.deepEqual(detail.timeline.filter(e=>e.kind==='case.reviewed').map(e=>e.detail.review).sort(),['checked','follow_up']);
  assert.deepEqual(detail.timeline,[...detail.timeline].sort((x,y)=>x.createdAt-y.createdAt || x.id.localeCompare(y.id)));
  assert.deepEqual({...await sql('SELECT * FROM bank_transfers WHERE id=?',verification.t.id).first()},{...reviewedBefore,review:'checked',review_note:''});
  assert.deepEqual((await sql('SELECT * FROM ledger_entries ORDER BY id').all()).results,ledgerBefore);
  assert.deepEqual((await sql('SELECT id,balance FROM accounts ORDER BY id').all()).results,balancesBefore);
  const comparison=await watch(`cases/${verification.t.id}/compare`,{});
  await watch(`cases/${verification.t.id}/compare`,{},400,undefined,{'Idempotency-Key':''});
  assert.deepEqual(comparison.combined,detail.assessment); assert.deepEqual(comparison.phase,detail.assessment); assert.equal(comparison.explain,null);
  assert.deepEqual(comparison.baseline,evaluate(detail.context,detail.features,'baseline').assessment);
  const measured=await member(), measuredDraft=await draft(measured,relative,1000), measuredOtp=await code(measured,measuredDraft);
  const features={reviewVisibleMs:4000,editReturns:0,hiddenCount:0,hiddenMs:0,phase:{amountVisibleMs:3000,amountPauseCount:0,reviewVisibleMs:4000,reviewPauseCount:0}};
  tick(10000);
  await measured(`transfers/${measuredDraft.id}/confirm`,{pin,otp:measuredOtp,features});
  const measuredCase=await measured(`cases/${measuredDraft.id}`), compareKey=crypto.randomUUID();
  const measuredCompare=await measured(`cases/${measuredDraft.id}/compare`,{},200,compareKey);
  assert.deepEqual(measuredCompare.combined,measuredCase.assessment);
  assert.deepEqual(measuredCompare.phase,evaluate(measuredCase.context,features,'phase').assessment);
  assert.deepEqual(measuredCompare.explain,explain(features)); assert.ok(measuredCompare.explain);
  assert.deepEqual(await measured(`cases/${measuredDraft.id}/compare`,{},200,compareKey),measuredCompare);
  assert.deepEqual(await measured(`cases/${measuredDraft.id}`),measuredCase);

  const analyst=await member(); env.ANALYST_USERS=' nobody, '+analyst.username.toUpperCase()+' , ';
  assert.deepEqual((await analyst('cases')).cases,[]);
  await analyst(`cases/${sent.t.id}`,undefined,404);
  const allCases=(await analyst('cases?scope=all')).cases;
  assert.equal(allCases.length,await scalar("SELECT COUNT(*) AS n FROM bank_transfers WHERE kind='transfer' AND risk_json IS NOT NULL"));
  assert.deepEqual(allCases.map(r=>r.id),[...allCases].sort((x,y)=>(y.risk.score??-1)-(x.risk.score??-1) || y.createdAt-x.createdAt || x.id.localeCompare(y.id)).map(r=>r.id));
  for (const row of allCases) for (const side of ['from','to']) assert.match(row[side].number,/^\*{8}\d{4}$/);
  const masked=await analyst(`cases/${sent.t.id}?scope=all`);
  assert.equal(masked.from.number,'********'+a.profile.account.number.slice(-4));
  assert.equal(masked.to.number,'********'+b.profile.account.number.slice(-4));
  const analystReviewKey=crypto.randomUUID();
  await analyst(`cases/${sent.t.id}/review?scope=all`,{review:'false_alarm',note:'Đã đối chiếu'},200,analystReviewKey);
  assert.equal(await scalar("SELECT COUNT(*) AS n FROM audit_events WHERE transfer_id=? AND kind='case.reviewed' AND user_id=?",sent.t.id,analyst.profile.user.id),1);
  assert.deepEqual((await analyst(`cases/${sent.t.id}/compare?scope=all`,{})).combined,ownCase.assessment);
  env.ANALYST_USERS='';
  await analyst(`cases/${sent.t.id}/review?scope=all`,{review:'false_alarm',note:'Đã đối chiếu'},403,analystReviewKey);
  console.log('PASS A7 danh bạ CRUD/chống trùng; B3 scope, che số, timeline, snapshot/phase/explain, review nguyên tử; cách ly mọi :id');

  const limited=await member();
  assert.equal((await slow(limited,relative,1000)).result.status,'completed');
  // Establish a genuinely known payee, then start a fresh VN banking day at 08:00.
  const day=86400000;
  tick(Math.floor((now+7*3600000)/day)*day-7*3600000+2*day+8*3600000-now);
  await limited('auth/login',{username:limited.username,password});
  for (const amount of [50000000,50000000,50000000,30000000]) await limited('topups',{accountId:limited.profile.account.id,amount},201);
  await limited('topups',{accountId:limited.profile.account.id,amount:1001},201);
  for (let i=0;i<2;i++) {
    if (i) { tick(3600001); await limited('auth/login',{username:limited.username,password}); }
    const large=await slow(limited,relative,100000000);
    assert.equal(large.result.status,'completed');
    assert.equal(await countLedger(large.t),2);
  }
  assert.equal((await limited('me')).accounts[0].balance,1);
  assert.equal(await scalar("SELECT SUM(amount) AS n FROM bank_transfers WHERE from_account_id=? AND kind='transfer' AND status='completed' AND completed_at>=?",limited.profile.account.id,Math.floor((now+7*3600000)/day)*day-7*3600000),200000000);
  const overLimit=await draft(limited,relative,1); tick(5000);
  assert.match((await confirm(limited,overLimit,undefined,409)).error,/200 triệu/);
  assert.equal(await countLedger(overLimit),0);
  const failedEngine=await member(), fallback=await draft(failedEngine,relative,1000), fallbackCode=await code(failedEngine,fallback);
  tick(5000);
  // Inject a read failure in fact gathering, through the binding rather than changing engine code.
  const normalDb=env.DB;
  env.DB={...normalDb,batch:async statements => {
    if (statements.length===5) throw new Error('Synthetic unavailable fact store');
    return normalDb.batch(statements);
  }};
  try {
    const held=await confirm(failedEngine,fallback,fallbackCode);
    assert.equal(held.status,'held'); assert.equal(held.assessment.policyVersion,'fallback-v1');
    assert.equal(await countLedger(fallback),0);
  } finally { env.DB=normalDb; }
  const fallbackComparison=await failedEngine(`cases/${fallback.id}/compare`,{});
  assert.equal(fallbackComparison.combined.policyVersion,'fallback-v1');
  assert.deepEqual(fallbackComparison.phase,fallbackComparison.combined);
  env.ANALYST_USERS=failedEngine.username;
  const fallbackQueue=(await failedEngine('cases?scope=all')).cases;
  assert.equal(fallbackQueue.at(-1).id,fallback.id); assert.equal(fallbackQueue.at(-1).risk.score,null);
  env.ANALYST_USERS='';
  const racing=await member(), race=await draft(racing,relative,1000), raceCode=await code(racing,race); tick(5000);
  const stopped=racing(`transfers/${race.id}/respond`,{choice:'hold'});
  const racingConfirm=confirm(racing,race,raceCode,409);
  await Promise.all([stopped,racingConfirm]); assert.equal(await countLedger(race),0);
  console.log('PASS hạn mức chuyển 200 triệu, lỗi gatherFacts giữ tiền, hold chạy đua confirm');

  const paging=await member();
  for (let i=0;i<23;i++) await paging('topups',{accountId:paging.profile.account.id,amount:1},201);
  const notificationPage=await paging('notifications');
  assert.equal(notificationPage.notifications.length,20); assert.equal(notificationPage.unread,24);
  assert.ok(notificationPage.nextCursor);
  const existingNotifications=(await sql('SELECT id FROM notifications WHERE user_id=? ORDER BY created_at DESC,id ASC',paging.profile.user.id).all()).results.map(r=>r.id);
  assert.deepEqual(notificationPage.notifications.map(r=>r.id),existingNotifications.slice(0,20));
  tick(1);
  const page1=await paging(`accounts/${paging.profile.account.id}/entries`);
  assert.equal(page1.entries.length,20); assert.ok(page1.nextCursor);
  await paging('topups',{accountId:paging.profile.account.id,amount:1},201);
  const notificationPage2=await paging('notifications?after='+encodeURIComponent(notificationPage.nextCursor));
  assert.equal(notificationPage2.nextCursor,null);
  assert.deepEqual([...notificationPage.notifications,...notificationPage2.notifications].map(r=>r.id),existingNotifications);
  const newest=(await paging('notifications')).notifications[0];
  assert.ok(!existingNotifications.includes(newest.id));
  await paging('notifications?after='+btoa('null'),undefined,400);
  await paging('notifications?after=bad&after=bad',undefined,400);
  const outsider=await member();
  await outsider('notifications?after='+encodeURIComponent(notificationPage.nextCursor),undefined,400);
  const outsiderNotification=(await outsider('notifications')).notifications[0];
  await paging('notifications/read',{ids:[newest.id,outsiderNotification.id]},404);
  assert.equal(await scalar('SELECT read_at AS n FROM notifications WHERE id=?',newest.id),null);
  for (const body of [{ids:[]},{ids:[newest.id,newest.id]},{ids:[newest.id],all:true},{all:false},{ids:Array.from({length:101},(_,i)=>String(i))}]) await paging('notifications/read',body,400);
  const readKey=crypto.randomUUID(), readBody={ids:[newest.id]};
  const readResult=await paging('notifications/read',readBody,200,readKey);
  assert.deepEqual(readResult,{updated:1,unread:24});
  assert.deepEqual(await paging('notifications/read',readBody,200,readKey),readResult);
  assert.deepEqual(await paging('notifications/read',readBody),{updated:0,unread:24});
  const reads=await Promise.all([paging('notifications/read',{all:true}),paging('notifications/read',{all:true})]);
  assert.equal(reads.reduce((sum,r)=>sum+r.updated,0),24); assert.ok(reads.every(r=>r.unread===0));
  assert.equal((await paging('me')).unread,0);
  assert.equal((await outsider('notifications')).unread,1);
  assert.ok((await paging('notifications')).notifications.every(r=>r.readAt!==null));
  for (let i=0;i<99;i++) await outsider('topups',{accountId:outsider.profile.account.id,amount:1},201);
  const hundredIds=(await sql('SELECT id FROM notifications WHERE user_id=?',outsider.profile.user.id).all()).results.map(r=>r.id);
  assert.equal(hundredIds.length,100);
  assert.deepEqual(await outsider('notifications/read',{ids:hundredIds}),{updated:100,unread:0});
  console.log('PASS A7 thông báo: phân trang có dữ liệu mới, thứ tự hòa thời gian, cách ly, ids/all, retry và cập nhật đồng thời');
  const page2=await paging(`accounts/${paging.profile.account.id}/entries?cursor=${encodeURIComponent(page1.nextCursor)}`);
  const combined=[...page1.entries,...page2.entries].map(r=>r.id);
  assert.equal(new Set(combined).size,combined.length);
  assert.ok(combined.length>=24);
  await paging(`accounts/${paging.profile.account.id}/entries?min=1&cursor=${encodeURIComponent(page1.nextCursor)}`,undefined,400);
  await paging(`accounts/${paging.profile.account.id}/entries?cursor=${btoa('null')}`,undefined,400);
  await paging('topups',{accountId:paging.profile.account.id,amount:50000001},409);
  for (let i=0;i<3;i++) await paging('topups',{accountId:paging.profile.account.id,amount:50000000},201);
  await paging('topups',{accountId:paging.profile.account.id,amount:30000000},409);
  for (let i=0;i<30;i++) await paging(`accounts/lookup?number=${flagged}`);
  await paging(`accounts/lookup?number=${flagged}`,undefined,429);
  const logged=await member(), otherSession=client(); tick(1);
  await otherSession('auth/login',{username:logged.username,password});
  await logged('me/password',{current:password,next:'mat-khau-moi-de-kiem-thu'});
  await otherSession('me',undefined,401);
  await logged('me/pin',{password:'mat-khau-moi-de-kiem-thu',nextPin:'123789'});
  await logged('auth/logout-all',{}); await logged('me',undefined,401);
  const unknown=client(), wrongUser=client();
  assert.deepEqual(await unknown('auth/login',{username:'does_not_exist',password},401),await wrongUser('auth/login',{username:b.username,password:'wrong'},401));
  for (let i=1;i<5;i++) await wrongUser('auth/login',{username:b.username,password:'wrong'},401);
  await wrongUser('auth/login',{username:b.username,password:'wrong'},423);
  await wrongUser('auth/login',{username:b.username,password},423);
  const idle=await member(); tick(900001); await idle('me',undefined,401);
  const guest=client(), guestResult=await guest('auth/guest',{},201);
  assert.match(guestResult.demoPin,/^\d{6}$/); await guest('me/password',{current:'x',next:'abcdefghij'},409);
  await guest('auth/logout',{}); assert.equal(guest.jar.has('nhip_an_session'),false);
  const invalid=client();
  await invalid('auth/register',{username:'unsafe',displayName:'<img onerror>',password,pin},400);
  await invalid('auth/register',{username:'unsafe',displayName:'Mây Thử',password:'password123',pin},400);
  await invalid('auth/guest',{},403,undefined,{Origin:'https://other.test'});
  for (let i=0;i<28;i++) await invalid('auth/login',{username:'unknown_name',password},i<5?401:423);
  await invalid('auth/login',{username:'unknown_name',password},429);
  // Two preceding registration attempts also consume the IP quota.
  console.log('PASS phân trang, hạn mức nạp, tra cứu, đổi bí mật, thu hồi phiên và xác thực');

  const rate=await member();
  for (let i=0;i<234;i++) await rate('me');
  await rate('beneficiaries',{toNumber:relative,nickname:''},400); // 235: POST
  await patch(rate,'beneficiaries/missing',{toNumber:relative,nickname:'Thử'},404); // 236: PATCH
  await remove(rate,'beneficiaries/missing',404); // 237: DELETE
  await rate('auth/login',{},400); // 238: public route still counts for a live session
  await rate('missing',undefined,404); // 239: unknown route still counts
  const edge=await Promise.all([rate('me',undefined,[200,429]),rate('me',undefined,[200,429])]);
  assert.deepEqual(edge.map(r=>r.status).sort(),[200,429]); // exactly request 240 wins
  await rate('auth/logout',{},429);
  const separateSession=client();
  await separateSession('auth/login',{username:rate.username,password});
  await separateSession('me');
  tick(60000); await rate('me');
  console.log('PASS 240 yêu cầu/phút/phiên: đủ GET/POST/PATCH/DELETE, auth/404, biên song song, phiên riêng và hết cửa sổ');

  const totals=(await sql('SELECT direction,SUM(amount) AS amount,COUNT(*) AS n FROM ledger_entries GROUP BY direction ORDER BY direction').all()).results;
  assert.equal(totals[0].amount,totals[1].amount); assert.equal(totals[0].n,totals[1].n);
  assert.equal(await scalar("SELECT COUNT(*) AS n FROM bank_transfers t WHERE (status='completed' AND (SELECT COUNT(*) FROM ledger_entries WHERE transfer_id=t.id)<>2) OR (status<>'completed' AND EXISTS(SELECT 1 FROM ledger_entries WHERE transfer_id=t.id))"),0);
  const stored=(await sql('SELECT request_body,response FROM bank_idempotency').all()).results;
  for (const row of stored) {
    const request=JSON.parse(row.request_body);
    if (request.pin) assert.match(request.pin,/^[a-f0-9]{64}$/);
    if (request.otp) assert.match(request.otp,/^[a-f0-9]{64}$/);
    assert.ok(!row.request_body.includes(password));
  }
  for (const row of (await sql('SELECT detail_json FROM audit_events').all()).results) assert.ok(!/"(password|pin|otp|token)"\s*:/.test(row.detail_json));
  // Inspect every persisted column in every table, not only audit/idempotency.
  // Parse JSON recursively so short PIN/OTP values cannot hide in a nested body.
  // Match short secrets as complete values to avoid accidental matches in amounts,
  // timestamps, account numbers or random hashes; long passwords/tokens also use substring checks.
  function assertNoSecret(value, location) {
    if (typeof value==='string') {
      for (const secret of secrets) assert.ok(value!==secret && !(secret.length>=10 && value.includes(secret)),`Bí mật dạng rõ tại ${location}`);
      if (/^[\[{]/.test(value)) {
        let parsed; try { parsed=JSON.parse(value); } catch { return; }
        assertNoSecret(parsed,location);
      }
    } else if (value && typeof value==='object') {
      for (const item of Object.values(value)) assertNoSecret(item,location);
    }
  }
  const tables=(await sql("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()).results;
  for (const {name} of tables) {
    const rows=(await sql('SELECT * FROM "'+name.replaceAll('"','""')+'"').all()).results;
    for (const row of rows) for (const [column,value] of Object.entries(row)) assertNoSecret(value,`${name}.${column}`);
  }
  assert.deepEqual((await sql('PRAGMA foreign_key_check').all()).results,[]);
  console.log(`PASS tổng nợ = tổng có = ${totals[0].amount}; mỗi completed đúng một cặp bút toán; quét ${tables.length} bảng, không lưu mật khẩu/PIN/OTP/token rõ`);
} finally { Date.now=originalNow; db.close(); }
