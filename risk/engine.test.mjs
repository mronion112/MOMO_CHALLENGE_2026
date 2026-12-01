import assert from 'node:assert/strict';
import { evaluateRisk, LADDER, RULE_CODES, ENGINE_VERSION } from './engine.js';

const MIN = 60000;
// A settled customer paying a saved payee: the baseline every attack is a deviation from.
const calm = (overrides = {}) => {
  const base = {
    transfer: { amount: 300000, balanceBefore: 20000000, msDraftToConfirm: 25000, pinFailures: 0 },
    payee: { isNew: false, flagged: false, accountAgeMs: 90 * 86400000, distinctSenders24h: 1 },
    sender: { accountAgeMs: 30 * 86400000, completedCount: 12, medianAmount: 400000, maxAmount: 3000000, msSinceInbound: null, lastInboundAmount: null },
    velocity: { out1h: 0, out24h: 1, sumOut1h: 0, sumOut24h: 300000, newPayees24h: 0, nearThreshold24h: 0, sumToNewPayees24h: 0, msSincePrevOut: 6 * 3600000, cadenceCv: null, alerts1h: 0 },
    session: { msSincePasswordChange: null, msSincePinChange: null, failedLogins24h: 0, newClient: false, activeSessions: 1 },
    telemetry: { claimedMs: null }
  };
  for (const [section, values] of Object.entries(overrides)) Object.assign(base[section], values);
  return base;
};
const run = (overrides, features = null) => evaluateRisk(calm(overrides), features);
const codes = result => result.reasons.map(reason => reason.code);

// Shape, determinism, ladder.
const quiet = run({});
assert.equal(quiet.engineVersion, ENGINE_VERSION);
assert.equal(quiet.score, 0);
assert.equal(quiet.action, 'continue');
assert.deepEqual(quiet.reasons, []);
assert.deepEqual(run({}), quiet);
assert.deepEqual(LADDER.map(step => step[1]), ['block', 'hold', 'verify', 'step_up', 'continue']);
assert.equal(new Set(RULE_CODES).size, RULE_CODES.length);
assert.throws(() => evaluateRisk(null), TypeError);
assert.throws(() => evaluateRisk({ transfer: { amount: 0 } }), TypeError);

// Unknown facts never add points: only the amount is required.
assert.equal(evaluateRisk({ transfer: { amount: 300000 } }).score, 0);
assert.equal(evaluateRisk({ transfer: { amount: 300000, msDraftToConfirm: null }, velocity: { msSincePrevOut: null, cadenceCv: null } }).score, 0);

// Legitimate use must pass: several payments to saved payees, a large one to a saved payee,
// one first payment to a new payee, and moving most of the balance to a saved payee.
for (const benign of [
  { velocity: { out1h: 3, out24h: 6 } },
  { transfer: { amount: 4000000 } },
  { transfer: { amount: 2000000 }, payee: { isNew: true } },
  { transfer: { amount: 19000000 } },
  { transfer: { amount: 2000000, msDraftToConfirm: 4000 } }
]) assert.equal(run(benign).action, 'continue', JSON.stringify(benign));

// The existing context and behaviour policy still decides the TechIn Bank question.
const newHigh = run({ transfer: { amount: 6000000 }, payee: { isNew: true },
  sender: { medianAmount: 900000, maxAmount: 10000000 } });
assert.equal(newHigh.action, 'verify');
assert.equal(newHigh.reasons[0].code, 'CONTEXT_OR_BEHAVIOR');
const flagged = run({ payee: { flagged: true } });
assert.equal(flagged.action, 'verify');
assert.equal(flagged.reasons[0].code, 'PAYEE_FLAGGED');
const fidgety = run({ transfer: { amount: 2000000 }, payee: { isNew: true } },
  { reviewVisibleMs: 17000, editReturns: 10, hiddenCount: 0, hiddenMs: 0 });
assert.equal(fidgety.action, 'verify');
assert.equal(fidgety.behavior.coverage, 'sufficient');

// Credential changes support a decision, but do not create friction on their own.
const credentialOnly = run({ session: { msSincePasswordChange: 5 * MIN } });
assert.equal(credentialOnly.score, 20);
assert.equal(credentialOnly.action, 'continue');
// Several live sessions alone are ordinary (phone, laptop, private tab)...
const sessionsOnly = run({ session: { activeSessions: 3 } });
assert.equal(sessionsOnly.score, 20);
assert.equal(sessionsOnly.action, 'continue');
// ...but they still add up with another account-takeover signal.
assert.equal(run({ session: { activeSessions: 3, msSincePasswordChange: 5 * MIN } }).action, 'step_up');
// A strong deviation from the sender's own history is actionable on its own.
assert.equal(run({ transfer: { amount: 3550000 }, payee: { isNew: true },
  sender: { completedCount: 12, medianAmount: 180000, maxAmount: 700000 } }).action, 'step_up');

// Account takeover: unfamiliar client, credentials just changed, new payee, balance emptied.
const takeover = run({ transfer: { amount: 19000000 }, payee: { isNew: true },
  session: { newClient: true, msSincePasswordChange: 5 * MIN } });
assert.equal(takeover.action, 'block');
for (const code of ['CONTEXT_OR_BEHAVIOR', 'CREDENTIAL_CHANGE', 'NEW_CLIENT', 'NEW_CLIENT_NEW_PAYEE', 'DRAIN_SINGLE']) assert.ok(codes(takeover).includes(code), code);
// The quiet version of the same attack (under every amount limit) still gets the question...
const quietTakeover = run({ transfer: { amount: 4900000 }, payee: { isNew: true }, session: { newClient: true },
  sender: { medianAmount: 900000, maxAmount: 10000000 } });
assert.equal(quietTakeover.action, 'verify');
// ...and repeating it is caught by the day window, not the single transfer.
const secondSlice = run({ transfer: { amount: 4900000 }, payee: { isNew: true }, session: { newClient: true },
  sender: { medianAmount: 900000, maxAmount: 10000000 },
  velocity: { out1h: 1, out24h: 2, nearThreshold24h: 2, newPayees24h: 1, sumOut1h: 4900000 } });
assert.equal(secondSlice.action, 'hold');
assert.ok(codes(secondSlice).includes('STRUCTURING_NEAR_LIMIT'));

// Scripts: faster than a hand, or metronome-regular.
assert.equal(run({ transfer: { msDraftToConfirm: 300 } }).action, 'hold');
assert.equal(run({ transfer: { msDraftToConfirm: 300 }, velocity: { msSincePrevOut: 900 } }).action, 'block');
assert.equal(run({ transfer: { msDraftToConfirm: 1000 } }).action, 'step_up');
assert.equal(run({ transfer: { msDraftToConfirm: 1000 }, velocity: { msSincePrevOut: 2000, cadenceCv: 0.01 } }).action, 'block');
// A patient script that waits like a person is caught by volume instead.
assert.equal(run({ velocity: { out1h: 10, out24h: 22 } }).action, 'verify');
assert.equal(run({ velocity: { out1h: 10, out24h: 22, alerts1h: 3 } }).action, 'hold');
// Clicking through the question or the OTP repeatedly escalates on its own.
assert.equal(run({ velocity: { out1h: 6, out24h: 6, alerts1h: 4 } }).action, 'verify');
assert.equal(run({ velocity: { out1h: 10, out24h: 12, alerts1h: 4 } }).action, 'hold');

// Structuring: one payee, slices under the limit that add up past it.
const split = run({ transfer: { amount: 2500000 }, payee: { isNew: true }, velocity: { sumToNewPayees24h: 4000000, out1h: 2, out24h: 2 } });
assert.ok(codes(split).includes('STRUCTURING_SPLIT'));
assert.equal(split.action, 'verify');
const thirdSlice = run({ transfer: { amount: 4000000 }, payee: { isNew: true }, velocity: { sumToNewPayees24h: 8000000, out1h: 2, out24h: 2 } });
// Several payments to someone known for more than a day are not structuring.
assert.equal(run({ transfer: { amount: 4000000 }, payee: { isNew: false }, velocity: { sumToNewPayees24h: 0, out1h: 1, out24h: 1 } }).action, 'continue');
assert.equal(thirdSlice.action, 'block');
assert.ok(codes(thirdSlice).includes('STRUCTURING_CONTINUED'));

// Mule patterns: pass-through of fresh funds, and a young payee collecting from many senders.
const passThrough = run({ transfer: { amount: 9000000 }, payee: { isNew: true }, sender: { msSinceInbound: 4 * MIN, lastInboundAmount: 10000000 } });
assert.ok(codes(passThrough).includes('PASS_THROUGH'));
assert.equal(passThrough.action, 'block');
const collector = run({ transfer: { amount: 2000000 }, payee: { isNew: true, accountAgeMs: 3600000, distinctSenders24h: 7 } });
assert.deepEqual(codes(collector), ['PAYEE_FAN_IN']);
assert.equal(collector.action, 'step_up');
// Fan-out: spraying new payees.
assert.equal(run({ transfer: { amount: 1000000 }, payee: { isNew: true }, velocity: { newPayees24h: 6, out1h: 6, out24h: 6 } }).action, 'verify');

// Spoofed telemetry: the client claims more on-screen time than the server's own clock allows.
const spoof = run({ transfer: { amount: 2000000, msDraftToConfirm: 3000 }, payee: { isNew: true }, telemetry: { claimedMs: 30000 } },
  { reviewVisibleMs: 30000, editReturns: 1, hiddenCount: 0, hiddenMs: 0 });
assert.ok(codes(spoof).includes('TELEMETRY_MISMATCH'));
assert.equal(spoof.action, 'step_up');

// Reports from other customers: one is a hint, two ask the question on their own.
assert.equal(run({ payee: { reports: 1 } }).action, 'continue');
assert.equal(run({ payee: { reports: 2 } }).action, 'verify');
// A fresh loan passed on to a new payee.
const loanOut = run({ transfer: { amount: 9000000 }, payee: { isNew: true }, sender: { msSinceLoan: 10 * MIN, lastLoanAmount: 10000000 } });
assert.ok(codes(loanOut).includes('LOAN_THEN_OUT'));
assert.equal(loanOut.action, 'block');
assert.ok(!codes(run({ transfer: { amount: 9000000 }, sender: { msSinceLoan: 10 * MIN, lastLoanAmount: 10000000 } })).includes('LOAN_THEN_OUT'));
// Dictated account number: client-side, so it only ever adds evidence.
const dictated = evaluateRisk(calm({ transfer: { amount: 2000000 }, payee: { isNew: true } }),
  { reviewVisibleMs: 20000, editReturns: 0, hiddenCount: 0, hiddenMs: 0, passive: { payeeEntryMs: 30000, payeePauseCount: 4, payeePasted: 0, amountEntryMs: 3000 } });
assert.deepEqual(codes(dictated), ['DICTATED_PAYEE']);
assert.equal(dictated.action, 'continue');
assert.equal(dictated.behavior.coverage, 'sufficient');
const pasted = evaluateRisk(calm({ transfer: { amount: 2000000 }, payee: { isNew: true } }),
  { reviewVisibleMs: 20000, editReturns: 0, hiddenCount: 0, hiddenMs: 0, passive: { payeeEntryMs: 200, payeePauseCount: 0, payeePasted: 1, amountEntryMs: 3000 } });
assert.equal(pasted.score, 0);

// Reasons are ordered strongest first and add up to the score.
assert.equal(takeover.score, takeover.reasons.reduce((sum, reason) => sum + reason.points, 0));
assert.ok(takeover.reasons.every((reason, i, all) => i === 0 || all[i - 1].points >= reason.points));
assert.ok(takeover.reasons.every(reason => typeof reason.text === 'string' && reason.text.length > 10));

console.log('Risk engine assertions passed; hand-built fact fixtures, no participants and no claim about real fraud rates.');
