import assert from 'node:assert/strict';
import { assess, compareAssessments, PHASE_POLICY_VERSION, PHASE_CONTRACT_VERSION } from '../risk/index.js';
import model, { referenceRows } from '../risk/model.js';
import { distance, fitReference } from '../risk/fit-core.js';

// Run: node risk/test.mjs && node evaluation/phase.mjs
// Labels below are fixture annotations only; they are never passed to assess.
const context = Object.freeze({ newPayee: true, amountBand: 'medium' });
const normal = { ...referenceRows[3] };
const invoice = hiddenMs => ({ reviewVisibleMs: 17000, editReturns: 0, hiddenCount: 1, hiddenMs });
const unusual = invoice(240000);
const phase = (amountPauseCount, reviewPauseCount, amountVisibleMs = 20000, reviewVisibleMs = 30000) => ({
  amountVisibleMs, amountPauseCount, reviewVisibleMs, reviewPauseCount
});
const observed = (aggregate, measurements) => ({ ...aggregate, phase: measurements });
const coached = observed(unusual, phase(2, 1));
const fixtures = [
  { name: 'normal', label: 'benign', features: observed(normal, phase(0, 0)), active: 'continue', candidate: 'continue' },
  { name: 'benign short invoice lookup', label: 'benign', features: observed(invoice(15000), phase(0, 1, 3000, 17000)), active: 'continue', candidate: 'continue' },
  { name: 'benign long invoice lookup', label: 'benign', features: observed(unusual, phase(0, 1, 3000, 17000)), active: 'continue', candidate: 'continue' },
  { name: 'coached', label: 'coached', features: coached, active: 'verify', candidate: 'verify' },
  { name: 'quiet coached', label: 'coached', features: observed(normal, phase(2, 1)), active: 'continue', candidate: 'continue' },
  { name: 'identical behavior, benign label', label: 'benign', features: coached, active: 'verify', candidate: 'verify' },
  { name: 'identical behavior, coached label', label: 'coached', features: coached, active: 'verify', candidate: 'verify' },
  { name: 'consent off', label: 'unobserved', features: null, active: 'continue', candidate: 'continue' }
];

// Pin model inputs, fitting configuration and contract for deterministic replay.
assert.equal(PHASE_CONTRACT_VERSION, 'phase-observation-v1');
assert.equal(PHASE_POLICY_VERSION, 'illustrative-policy-v3:phase-v1');
assert.equal(model.modelVersion, 'illustrative-synthetic-v1:knn-iqr-v1');
assert.equal(model.k, 3);
assert.equal(model.thresholdMethod, 'illustrative-reference-loo-q95-times-1.25-floor-0.5');
assert.deepEqual(model.featureNames, ['reviewVisibleMs', 'editReturns', 'hiddenCount', 'hiddenMs']);
const pinnedRows = [
  [12000, 0, 0, 0], [18000, 0, 0, 0], [24000, 1, 0, 0],
  [30000, 1, 0, 0], [36000, 2, 0, 0], [45000, 1, 0, 0],
  [60000, 2, 0, 0], [22000, 0, 1, 8000], [35000, 1, 1, 15000],
  [50000, 2, 1, 30000], [70000, 1, 2, 60000], [90000, 3, 2, 90000]
].map(values => Object.fromEntries(model.featureNames.map((key, i) => [key, values[i]])));
assert.deepEqual(model, fitReference(pinnedRows, 'illustrative-synthetic-v1', 3));
console.log(JSON.stringify({ contract: PHASE_CONTRACT_VERSION, policy: PHASE_POLICY_VERSION, model }, null, 2));

const reports = fixtures.map(fixture => {
  const snapshot = JSON.stringify(fixture.features);
  const comparison = compareAssessments(context, fixture.features);
  const active = assess(context, fixture.features);
  assert.deepEqual(active, comparison.combined);
  assert.equal(active.action, fixture.active, fixture.name);
  assert.equal(comparison.phase.action, fixture.candidate, fixture.name);
  assert.equal(JSON.stringify(fixture.features), snapshot);
  assert.deepEqual(comparison, compareAssessments(context, fixture.features));
  if (fixture.features) {
    const d = distance(model.featureNames.map(key => fixture.features[key]), model);
    assert.equal(comparison.phase.score, d / (1 + d));
    assert.equal(comparison.phase.policyVersion, PHASE_POLICY_VERSION);
    assert.equal(comparison.phase.coverage, 'sufficient');
  } else {
    assert.deepEqual(comparison.phase, comparison.combined);
  }
  return { fixture: fixture.name, annotation: fixture.label, context: 'new payee / medium',
    baseline: comparison.baseline.action, active: active.action, candidate: comparison.phase.action,
    score: active.score, coverage: comparison.phase.coverage };
});
console.table(reports);
assert.deepEqual(assess(context, fixtures[5].features, 'phase'), assess(context, fixtures[6].features, 'phase'));
console.log('Candidate explanation:', assess(context, coached, 'phase').reasons.join(' '));

const contexts = [false, true].flatMap(newPayee =>
  ['low', 'medium', 'high'].map(amountBand => ({ newPayee, amountBand })));
for (const current of contexts) {
  for (const aggregate of [normal, unusual]) {
    for (const amountCount of [0, 1, 2, 3]) {
      for (const reviewCount of [0, 1, 2]) {
        const features = observed(aggregate, phase(amountCount, reviewCount));
        const d = distance(model.featureNames.map(key => aggregate[key]), model);
        const candidate = assess(current, features, 'phase');
        const expected = current.newPayee && (current.amountBand === 'high' ||
          (current.amountBand === 'medium' && d > model.threshold && amountCount >= 2 && reviewCount >= 1));
        assert.equal(candidate.action, expected ? 'verify' : 'continue');
        assert.equal(assess(current, features).action, expected ? "verify" : assess(current, aggregate).action);
        assert.deepEqual(assess(current, features, 'baseline'), assess(current, null, 'baseline'));
      }
    }
  }
  for (const historical of [null, undefined, {}, normal, unusual, { ...normal, hiddenMs: null }]) {
    assert.deepEqual(assess(current, historical, 'phase'), assess(current, historical, 'combined'));
  }
  for (const key of model.featureNames) {
    for (const bad of [null, undefined, -1, 0.5, '0', Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      const incomplete = { ...coached, [key]: bad };
      const candidate = assess(current, incomplete, 'phase');
      const incumbent = assess(current, incomplete);
      assert.equal(candidate.action, incumbent.action);
      assert.equal(candidate.coverage, 'insufficient');
      assert.equal(candidate.score, null);
      assert.equal(candidate.policyVersion, PHASE_POLICY_VERSION);
    }
    const missing = { ...coached };
    delete missing[key];
    assert.equal(assess(current, missing, 'phase').coverage, 'insufficient');
  }
}

const limits = { amountVisibleMs: 86400000, amountPauseCount: 17280, reviewVisibleMs: 86400000, reviewPauseCount: 17280 };
const invalidPhases = [null, undefined, [], 'invalid', {}, { ...phase(2, 1), extra: 0 }];
for (const [key, maximum] of Object.entries(limits)) {
  const missing = phase(2, 1);
  delete missing[key];
  invalidPhases.push(missing);
  for (const bad of [-1, 0.5, maximum + 1, null, '0', NaN, Infinity]) {
    invalidPhases.push({ ...phase(2, 1), [key]: bad });
  }
  for (const valid of [0, maximum]) {
    assert.doesNotThrow(() => assess(context, observed(normal, { ...phase(2, 1), [key]: valid }), 'phase'));
  }
}
for (const invalid of invalidPhases) {
  assert.throws(() => assess(context, observed(normal, invalid), 'phase'), TypeError);
  assert.throws(() => assess(context, { phase: invalid }, 'phase'), TypeError);
}
// Aggregate review duration and phase review duration remain independent.
const independent = observed(unusual, phase(2, 1, 20000, 7000));
assert.equal(assess(context, independent, 'phase').score, assess(context, unusual).score);
assert.match(assess(context, independent, 'phase').reasons.join(' '), /hiển thị 7000 ms/);
assert.equal(assess(context, observed(unusual, phase(0, 0, 86400000, 86400000)), 'phase').action, 'continue');

// A transparent matched alert-budget illustration, not a fitted operating point.
// All rows share the same context. Exclude consent-off because it has no score.
const budget = 2;
const observedReports = reports.filter(row => row.coverage === 'sufficient');
const ranked = observedReports.map((row, index) => ({ ...row, index }))
  .sort((a, b) => b.score - a.score || a.index - b.index);
const activePool = ranked.filter(row => row.active === 'verify');
const candidatePool = ranked.filter(row => row.candidate === 'verify');
const allocated = pool => pool.slice(0, budget).map(row => row.fixture);
const boundaryTies = pool => pool.length > budget
  ? pool.filter(row => row.score === pool[budget - 1].score).map(row => row.fixture) : [];
console.log(JSON.stringify({ illustrativeMatchedAlertBudget: budget,
  activeEligible: activePool.length, candidateEligible: candidatePool.length,
  activeAllocated: allocated(activePool), candidateAllocated: allocated(candidatePool),
  activeBoundaryTies: boundaryTies(activePool), candidateBoundaryTies: boundaryTies(candidatePool),
  tieRule: 'Equal scores use fixture order, never annotations. Reordering tied fixtures can change allocations; no outcome comparison is justified by this arbitrary tie break.'
}, null, 2));
console.log('Synthetic executable regression fixtures only; no participants and no empirical effectiveness claim. Scenario names do not establish intent. Opposite annotations with identical measurements produce identical results; quiet coached behavior may remain below the legacy threshold. Invoice fixtures share one hidden interval and 17 s visible review; hidden lookup lasts 15 or 240 s and contributes no phase pauses. These scorer tests do not validate browser timing or interruption collection. Default confirmation remains combined; phase is observation only.');
