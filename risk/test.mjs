import assert from 'node:assert/strict';
import { assess, explain, POLICY_VERSION } from './index.js';
import model, { referenceRows } from './model.js';
import { distance, fitReference } from './fit-core.js';

const low = { newPayee: false, amountBand: 'low' };
const medium = { newPayee: true, amountBand: 'medium' };
const high = { newPayee: true, amountBand: 'high' };
const normal = referenceRows[3];
const unusual = { ...normal, editReturns: 100 };
const zeros = { reviewVisibleMs: 0, editReturns: 0, hiddenCount: 0, hiddenMs: 0 };
const contexts = [false, true].flatMap(newPayee =>
  ['low', 'medium', 'high'].map(amountBand => ({ newPayee, amountBand })));
const rawDistance = features => distance(model.featureNames.map(name => features[name]), model);
const baselineAction = context => context.newPayee && context.amountBand === 'high' ? 'verify' : 'continue';

function checkAssessment(result) {
  assert.deepEqual(Object.keys(result).sort(), [
    'action', 'coverage', 'modelVersion', 'policyVersion', 'reasons', 'score'
  ].sort());
  assert.ok(['continue', 'verify'].includes(result.action));
  assert.ok(['sufficient', 'insufficient'].includes(result.coverage));
  assert.ok(Array.isArray(result.reasons) && result.reasons.length > 0);
  assert.ok(result.reasons.every(reason => typeof reason === 'string' && reason.trim().length > 0));
  assert.equal(result.modelVersion, model.modelVersion);
  assert.ok(result.policyVersion.startsWith(`${POLICY_VERSION}:`));
  assert.ok(result.score === null ||
    (Number.isFinite(result.score) && result.score >= 0 && result.score <= 1));
}

assert.deepEqual(model, fitReference(referenceRows, 'illustrative-synthetic-v1'));
assert.equal(model.participantCount, 0);
assert.equal(model.sampleCount, referenceRows.length);
assert.match(model.modelVersion, /illustrative-synthetic/);
assert.ok(rawDistance(normal) <= model.threshold);
assert.ok(rawDistance(unusual) > model.threshold);

// Full context matrix: high/new always verifies; behavior only adds medium/new.
for (const context of contexts) {
  for (const features of [normal, unusual, zeros]) {
    const d = rawDistance(features);
    const combined = assess(context, features);
    const baseline = assess(context, features, 'baseline');
    checkAssessment(combined);
    checkAssessment(baseline);
    assert.equal(combined.action,
      context.newPayee && (context.amountBand === 'high' ||
        (context.amountBand === 'medium' && d > model.threshold)) ? 'verify' : 'continue');
    assert.equal(combined.coverage, 'sufficient');
    assert.equal(combined.score, d / (1 + d));
    assert.equal(baseline.action, baselineAction(context));
    assert.equal(baseline.coverage, 'insufficient');
    assert.equal(baseline.score, null);
    assert.deepEqual(baseline, assess(context, null, 'baseline'));
    assert.deepEqual(combined, assess(context, features, 'combined'));
  }
}

// Same-context counterexample to context-only equivalence.
assert.equal(assess(medium, normal, 'baseline').action, 'continue');
assert.equal(assess(medium, unusual, 'baseline').action, 'continue');
assert.equal(assess(medium, normal).action, 'continue');
assert.equal(assess(medium, unusual).action, 'verify');
// A large behavior distance alone must not trigger verification everywhere.
assert.equal(assess(low, unusual).action, 'continue');
assert.equal(assess({ newPayee: true, amountBand: 'low' }, unusual).action, 'continue');
assert.equal(assess(high, normal).action, 'verify');
assert.equal(assess(low, unusual).score, assess(medium, unusual).score);

// Background duration is not a four-minute whitelist. Check both sides of that duration.
for (const hiddenMs of [15000, 239999, 240000, 240001, 600000]) {
  const lookup = { reviewVisibleMs: 17000, editReturns: 0, hiddenCount: 1, hiddenMs };
  assert.equal(assess(medium, lookup).action, 'continue');
  assert.equal(assess(high, lookup).action, 'verify');
  assert.equal(assess(medium, { ...lookup, editReturns: 10 }).action, 'verify');
  const d = rawDistance(lookup);
  assert.equal(assess(medium, lookup).score, d / (1 + d));
}

const invalidFeatures = [null, undefined, {}, [], 'invalid'];
for (const key of model.featureNames) {
  for (const bad of [null, undefined, NaN, Infinity, -Infinity, -1, '0', false, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    invalidFeatures.push({ ...normal, [key]: bad });
  }
  const missing = { ...normal };
  delete missing[key];
  invalidFeatures.push(missing);
  assert.equal(assess(medium, { ...normal, [key]: 0 }).coverage, 'sufficient');
}
for (const features of invalidFeatures) {
  for (const context of contexts) {
    const result = assess(context, features);
    checkAssessment(result);
    assert.equal(result.action, baselineAction(context));
    assert.equal(result.coverage, 'insufficient');
    assert.equal(result.score, null);
    assert.match(result.reasons[0], /dùng chính sách ngữ cảnh/);
  }
}

// Baseline does not read behavior, even when properties cannot be accessed.
const unreadable = Object.fromEntries(model.featureNames.map(name => [name, 0]));
Object.defineProperty(unreadable, 'reviewVisibleMs', { get() { throw new Error('Behavior was read'); } });
assert.deepEqual(assess(high, unreadable, 'baseline'), assess(high, null, 'baseline'));

const extreme = Object.fromEntries(model.featureNames.map(name => [name, Number.MAX_SAFE_INTEGER]));
checkAssessment(assess(medium, extreme));
assert.equal(assess(medium, extreme).coverage, 'sufficient');
assert.equal(assess(medium, extreme).action, 'verify');
assert.equal(assess(low, zeros).coverage, 'sufficient');

for (const policy of ['behavior', 'unknown', null, '']) {
  assert.throws(() => assess(low, normal, policy), TypeError);
}
for (const context of [null, undefined, {}, { newPayee: 'yes', amountBand: 'low' },
  { newPayee: true, amountBand: 'unknown' }]) {
  assert.throws(() => assess(context, normal), TypeError);
}

const snapshot = JSON.stringify({ high, normal, model });
assess(Object.freeze(high), Object.freeze(normal));
assert.equal(JSON.stringify({ high, normal, model }), snapshot);
assert.deepEqual(assess(medium, unusual), assess(medium, unusual));

const constant = Array.from({ length: 5 }, () => ({ ...zeros }));
assert.ok(fitReference(constant, 'illustrative-constant').scale.every(x => x > 0));
for (const row of referenceRows) {
  const values = model.featureNames.map(name => row[name]);
  const manual = model.references.map(reference => Math.sqrt(reference.reduce((sum, value, j) =>
    sum + ((values[j] - value) / model.scale[j]) ** 2, 0)))
    .sort((a, b) => a - b).slice(0, model.k).reduce((sum, value) => sum + value, 0) / model.k;
  assert.ok(Math.abs(distance(values, model) - manual) < 1e-12);
  assert.ok(Math.abs(assess(low, row).score - manual / (1 + manual)) < 1e-12);
}

// Scorer uses the four allowed measurements only. API rejects undeclared fields.
assert.deepEqual(assess(low, {
  ...normal, participantId: 'secret', scenarioId: 'pressure', laterAnswer: true
}), assess(low, normal));

const reasons = assess(medium, unusual).reasons.join(' ');
assert.match(reasons, /Người nhận mới/);
assert.match(reasons, /dải trung bình/);
assert.match(reasons, /bộ tham chiếu tự tạo/);
assert.match(reasons, /30000 ms/);
assert.match(reasons, /sửa 100 lần/);
assert.doesNotMatch(reasons, /đóng góp|bình phương|quan hệ nhân quả/);
assert.match(assess(low, unusual).reasons[0], /Người nhận không mới/);
assert.match(assess(high, normal).reasons[0], /dải cao/);
assert.match(assess(low, zeros).reasons.join(' '), /bị ẩn 0 lần, tổng cộng 0 ms/);

// v4: a flagged payee asks under every policy and coverage; absent or false changes nothing.
for (const context of contexts) {
  for (const features of [null, normal, unusual, { ...normal, phase: { amountVisibleMs: 0, amountPauseCount: 9, reviewVisibleMs: 0, reviewPauseCount: 9 } }]) {
    for (const policy of ['baseline', 'combined', 'phase']) {
      const plain = assess(context, features, policy);
      assert.deepEqual(assess({ ...context, payeeFlagged: false }, features, policy), plain);
      const flagged = assess({ ...context, payeeFlagged: true }, features, policy);
      assert.equal(flagged.action, 'verify');
      assert.match(flagged.reasons.join(' '), /danh sách cảnh báo mô phỏng/);
    }
  }
}
assert.throws(() => assess({ ...medium, payeeFlagged: 'yes' }, normal), TypeError);

// Analyst explanation: same distance as the scorer, k nearest references, top two deviations.
assert.equal(explain(null), null);
assert.equal(explain({ ...normal, hiddenMs: null }), null);
const why = explain(unusual);
assert.equal(why.distance, rawDistance(unusual));
assert.equal(why.threshold, model.threshold);
assert.equal(why.foregroundDistance, null);
assert.equal(why.nearest.length, model.k);
assert.deepEqual(Object.keys(why.nearest[0]), model.featureNames);
assert.equal(why.deviations[0].feature, 'editReturns');
assert.equal(why.deviations[0].value, 100);
assert.ok(why.deviations.length <= 2);
const away = explain({ reviewVisibleMs: 17000, editReturns: 0, hiddenCount: 1, hiddenMs: 240000 });
assert.ok(away.distance > model.threshold && away.foregroundDistance < model.threshold);

console.log('Technical assertions passed; synthetic fixtures only, zero participants. No browser/Worker execution or human effectiveness evaluation claimed.');
