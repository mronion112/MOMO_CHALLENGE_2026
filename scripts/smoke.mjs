import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { localDb } from './local-db.mjs';

const env = { DB: localDb() };
const url = 'https://nhipan.test';
function guest() {
  let cookie = '';
  return async (path, body, key = crypto.randomUUID(), expected) => {
    const headers = { cookie, origin: url };
    if (body !== undefined) Object.assign(headers, { 'Content-Type':'application/json', 'Idempotency-Key':key });
    const response = await worker.fetch(new Request(url + '/v1/' + path, {
      method: body === undefined ? 'GET':'POST', headers, body:JSON.stringify(body)
    }), env, {waitUntil: p=>p.catch(console.error)});
    if (response.headers.has('set-cookie')) cookie=response.headers.get('set-cookie').split(';')[0];
    const json = await response.json();
    if (expected) assert.equal(response.status, expected, path+': '+JSON.stringify(json));
    else assert.ok(response.ok,path+': '+JSON.stringify(json));
    return json;
  };
}
const a=guest(), b=guest();
const start=await a('session',{}), other=await b('session',{});
assert.notEqual(start.workspaceId, other.workspaceId);
const transfer=await a('transfers',{recipient:'friend',amount:100000});
const confirm='transfers/'+transfer.id+'/confirm';
const key=crypto.randomUUID();
const done=await a(confirm,{features:null},key);
assert.equal(done.status,'completed');
assert.equal(done.balance,start.balance-100000);
assert.deepEqual(await a(confirm,{features:null},key),done);
assert.equal((await a('session',{})).balance,done.balance);
const high=await a('transfers',{recipient:'new',amount:6000000});
const verify=await a('transfers/'+high.id+'/confirm',{features:null});
assert.equal(verify.status,'verify');
const held=await a('transfers/'+high.id+'/respond',{choice:'hold'});
assert.equal(held.status,'held'); assert.equal(held.balance,done.balance);
await a('cases/'+high.id+'/review',{review:'follow_up'});
const compare=await a('cases/'+high.id+'/compare',{});
assert.equal(compare.baseline.action,'verify');
assert.equal(compare.combined.action,'verify');
const cases=await a('cases');
assert.equal(cases.cases.find(c=>c.id===high.id).review,'follow_up');
assert.equal((await b('cases')).cases.length,0);
await b('cases/'+high.id+'/compare',{},undefined,404);
const score=await a('assessments',{context:{newPayee:true,amountBand:'medium'},features:{reviewVisibleMs:1000,editReturns:19,hiddenCount:7,hiddenMs:120000}});
assert.equal(score.action,'verify');
assert.equal((await a('assessments/'+score.assessmentId)).assessmentId,score.assessmentId);
await b('assessments/'+score.assessmentId,undefined,undefined,404);
console.log('PASS guest isolation, transfer, duplicate confirm, hold, review, policy comparison and independent scoring');
