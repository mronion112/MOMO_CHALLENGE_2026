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
assert.deepEqual(compare.phase, compare.combined);
assert.deepEqual(Object.keys(compare).sort(), ['baseline', 'combined', 'explain', 'phase']);
assert.equal(compare.explain, null);
const heldCase = cases.cases.find(c => c.id === high.id);
assert.equal(heldCase.finalChoice, 'hold');
assert.deepEqual(heldCase.context, { newPayee: true, amountBand: 'high' });
assert.equal(heldCase.features, null);

const { assess: phaseAssess } = await import('../risk/index.js');
const phaseGuest = guest();
await phaseGuest('session', {});
const mediumContext = { newPayee: true, amountBand: 'medium' };
const legacy = { reviewVisibleMs: 1000, editReturns: 19, hiddenCount: 7, hiddenMs: 120000 };
const emptyLegacy = { reviewVisibleMs: null, editReturns: null, hiddenCount: null, hiddenMs: null };
const phaseZero = { amountVisibleMs: 0, amountPauseCount: 0, reviewVisibleMs: 0, reviewPauseCount: 0 };
const phaseMax = { amountVisibleMs: 86400000, amountPauseCount: 17280, reviewVisibleMs: 86400000, reviewPauseCount: 17280 };
async function phaseReplay(features, context = mediumContext) {
  const amount = { low: 100000, medium: 1000000, high: 6000000 }[context.amountBand];
  const draft = await phaseGuest('transfers', { recipient: context.newPayee ? 'new' : 'friend', amount });
  const path = 'transfers/' + draft.id + '/confirm';
  const requestKey = crypto.randomUUID();
  const confirmed = await phaseGuest(path, { features }, requestKey);
  assert.deepEqual(await phaseGuest(path, { features }, requestKey), confirmed);
  const replay = await phaseGuest('cases/' + draft.id + '/compare', {});
  assert.deepEqual(await phaseGuest('cases/' + draft.id + '/compare', {}), replay);
  assert.deepEqual(replay.combined, confirmed.assessment);
  assert.notEqual(replay.combined.modelVersion, 'unavailable');
  assert.equal(confirmed.status, replay.combined.action === 'continue' ? 'completed' : 'verify');
  assert.deepEqual(replay.baseline, phaseAssess(structuredClone(context), structuredClone(features), 'baseline'));
  assert.deepEqual(replay.combined, phaseAssess(structuredClone(context), structuredClone(features), 'combined'));
  assert.deepEqual(replay.phase, features && Object.hasOwn(features, 'phase')
    ? phaseAssess(structuredClone(context), structuredClone(features), 'phase')
    : replay.combined);
  const stored = (await phaseGuest('cases')).cases.find(row => row.id === draft.id);
  assert.deepEqual(stored.features, features);
  assert.deepEqual(stored.context, context);
  assert.equal(stored.finalChoice, null);
  assert.equal(replay.explain.nearest.length, 3);
  return replay;
}
await phaseReplay(legacy);
await phaseReplay({ ...legacy, phase: phaseZero });
await phaseReplay({ ...legacy, phase: { ...phaseZero, amountPauseCount: 2, reviewPauseCount: 1 } });
await phaseReplay({ ...legacy, phase: phaseMax }, { newPayee: true, amountBand: 'high' });
await phaseReplay({ ...legacy, phase: phaseMax }, { newPayee: false, amountBand: 'low' });
const invoiceGuest = guest();
await invoiceGuest('session', {});
const invoiceFeatures = { reviewVisibleMs: 17000, editReturns: 0, hiddenCount: 1, hiddenMs: 240000 };
for (const [edits, expected] of [[0, 'completed'], [10, 'verify']]) {
  const draft = await invoiceGuest('transfers', { recipient: 'tuition', amount: 2000000 });
  const confirmed = await invoiceGuest('transfers/' + draft.id + '/confirm', {
    features: { ...invoiceFeatures, editReturns: edits }
  });
  assert.equal(confirmed.status, expected);
  assert.equal(confirmed.balance, 18000000);
  if (edits === 0) {
    // Emulate an assessment persisted before the upgrade; the operator must see its original decision.
    const oldDraft = await invoiceGuest('transfers', { recipient: 'tuition', amount: 2000000 });
    const previous = { ...confirmed.assessment, policyVersion: 'illustrative-policy-v2:combined', action: 'verify' };
    await env.DB.prepare('UPDATE transfers SET context_json = ?, features_json = ?, assessment_json = ?, status = ? WHERE id = ?')
      .bind(JSON.stringify(mediumContext), JSON.stringify(invoiceFeatures), JSON.stringify(previous), 'verify', oldDraft.id).run();
    const historical = await invoiceGuest('cases/' + oldDraft.id + '/compare', {});
    assert.deepEqual(historical.combined, previous);
    assert.deepEqual(historical.phase, previous);
  }
}
const capped = await phaseGuest('assessments', { context: mediumContext,
  features: { reviewVisibleMs: 86400001, editReturns: 10001, hiddenCount: 10001, hiddenMs: Number.MAX_SAFE_INTEGER } });
assert.equal(capped.score, phaseAssess(mediumContext,
  { reviewVisibleMs: 86400000, editReturns: 10000, hiddenCount: 10000, hiddenMs: 86400000 }).score);
const nullable = await phaseGuest('assessments', { context: mediumContext, features: { ...emptyLegacy, phase: phaseMax } });
assert.equal(nullable.coverage, 'insufficient');
await phaseGuest('assessments', { context: mediumContext, features: emptyLegacy });

const validationGuest = guest();
await validationGuest('session', {});
const validationDraft = await validationGuest('transfers', { recipient: 'friend', amount: 100000 });
async function invalidFeatures(features) {
  const error = await validationGuest('assessments', { context: mediumContext, features }, undefined, 400);
  assert.equal(typeof error.error, 'string');
}
for (const phase of [null, [], 0, 'phase', {}, { ...phaseZero, label: 'candidate' },
  JSON.parse('{"amountVisibleMs":0,"amountPauseCount":0,"reviewVisibleMs":0,"reviewPauseCount":0,"__proto__":{}}')]) {
  await invalidFeatures({ ...legacy, phase });
}
for (const name of Object.keys(phaseZero)) {
  const missing = { ...phaseZero };
  delete missing[name];
  await invalidFeatures({ ...legacy, phase: missing });
  for (const value of [-1, 0.5, '0', null, false, phaseMax[name] + 1, Number.MAX_SAFE_INTEGER + 1]) {
    await invalidFeatures({ ...legacy, phase: { ...phaseZero, [name]: value } });
  }
}
for (const name of Object.keys(legacy)) {
  const missing = { ...legacy };
  delete missing[name];
  await invalidFeatures(missing);
  for (const value of [-1, 0.5, '1', false, Number.MAX_SAFE_INTEGER + 1]) {
    await invalidFeatures({ ...legacy, [name]: value });
  }
}
await invalidFeatures({ ...legacy, label: 'candidate' });
await invalidFeatures([]);
await validationGuest('transfers/' + validationDraft.id + '/confirm', { features: { ...legacy, phase: null } }, undefined, 400);
await validationGuest('assessments', { context: mediumContext, features: legacy, policy: 'phase' }, undefined, 400);
const untouched = (await validationGuest('cases')).cases.find(row => row.id === validationDraft.id);
assert.equal(untouched.status, 'draft');
assert.equal(untouched.assessment, null);
console.log('PASS guest isolation, transfer, duplicate confirm, hold, review, independent scoring, strict phase validation, nullable aggregates, stored replay and incumbent confirmation');
