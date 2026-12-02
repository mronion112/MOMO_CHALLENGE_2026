import { choose, createRng, deriveSeed, integer, shuffle } from './prng.mjs';
import { BLIND_FAMILIES } from './blind-families.mjs';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MILLION = 1000000;
const ATTACK = 'attack';
const BENIGN = 'benign';
const familyIndex = new Map([[ATTACK, 0], [BENIGN, 0]]);

const splitOf = (label, index) => label === ATTACK
  ? index < 17 ? 'development' : index < 21 ? 'validation' : 'locked-test'
  : index < 14 ? 'development' : index < 17 ? 'validation' : 'locked-test';

function factsFor(rng, options = {}) {
  const amount = options.amount ?? integer(rng, 100000, 1200000);
  const claimedMs = options.claimedMs ?? null;
  return {
    transfer: {
      amount,
      balanceBefore: options.balanceBefore ?? 20000000,
      msDraftToConfirm: options.msDraftToConfirm ?? integer(rng, 4000, 45000),
      pinFailures: options.pinFailures ?? 0
    },
    payee: {
      isNew: options.isNew ?? false,
      flagged: options.flagged ?? false,
      accountAgeMs: options.accountAgeMs ?? integer(rng, 8, 100) * DAY,
      distinctSenders24h: options.distinctSenders24h ?? 1,
      reports: options.reports ?? 0
    },
    sender: {
      accountAgeMs: options.senderAgeMs ?? integer(rng, 30, 800) * DAY,
      completedCount: options.completedCount ?? integer(rng, 8, 80),
      medianAmount: options.medianAmount ?? 550000,
      maxAmount: options.maxAmount ?? 3500000,
      msSinceInbound: options.msSinceInbound ?? null,
      lastInboundAmount: options.lastInboundAmount ?? null,
      msSinceLoan: options.msSinceLoan ?? null,
      lastLoanAmount: options.lastLoanAmount ?? null
    },
    velocity: {
      out1h: options.out1h ?? 0,
      out24h: options.out24h ?? 0,
      sumOut1h: options.sumOut1h ?? 0,
      sumOut24h: options.sumOut24h ?? 0,
      newPayees24h: options.newPayees24h ?? 0,
      nearThreshold24h: options.nearThreshold24h ?? 0,
      sumToNewPayees24h: options.sumToNewPayees24h ?? 0,
      msSincePrevOut: options.msSincePrevOut ?? null,
      cadenceCv: options.cadenceCv ?? null,
      alerts1h: options.alerts1h ?? 0
    },
    session: {
      msSincePasswordChange: options.msSincePasswordChange ?? null,
      msSincePinChange: options.msSincePinChange ?? null,
      failedLogins24h: options.failedLogins24h ?? 0,
      newClient: options.newClient ?? false,
      activeSessions: options.activeSessions ?? 1
    },
    telemetry: { claimedMs }
  };
}

function measuredFeatures(rng, options = {}) {
  const reviewVisibleMs = options.reviewVisibleMs ?? integer(rng, 8000, 60000);
  const hiddenMs = options.hiddenMs ?? 0;
  return {
    reviewVisibleMs,
    editReturns: options.editReturns ?? integer(rng, 0, 2),
    hiddenCount: options.hiddenCount ?? (hiddenMs > 0 ? 1 : 0),
    hiddenMs
  };
}

function tx(rng, options = {}) {
  let features = options.features === null ? null : measuredFeatures(rng, options.features || {});
  if (features && options.passive) features = { ...features, passive: { ...options.passive } };
  // A client claim is only present in scenarios that explicitly set it. Deriving
  // this value from review/hidden timers while generating server elapsed time
  // independently creates accidental TELEMETRY_MISMATCH alerts in ordinary users.
  const claimedMs = options.claimedMs ?? null;
  return {
    elapsedSinceEpisodeStartMs: options.elapsedMs ?? 0,
    facts: factsFor(rng, { ...options, claimedMs }),
    features
  };
}

function family(id, name, label, category, builder, index, splitGroup = id) {
  const sequenceIndex = familyIndex.get(label) ?? 0;
  familyIndex.set(label, sequenceIndex + 1);
  const evaluationScope = splitGroup === 'matched-ambiguous-test'
    ? 'unidentifiable-matched-pair'
    : category === 'api-integrity' ? 'api-integrity-only' : 'fraud-detection';
  return { id, name, label, category, evaluationScope, split: splitOf(label, index ?? sequenceIndex), splitGroup, builder };
}

const attacks = [
  family('rapid-bursts', 'Rapid transaction bursts', ATTACK, 'automation', (rng, intensity) => {
    const count = integer(rng, 4, 7);
    return Array.from({ length: count }, (_, index) => tx(rng, {
      amount: Math.min(600000, integer(rng, 120000, 380000)), isNew: index === 0,
      msDraftToConfirm: integer(rng, 150, 350),
      out1h: index, out24h: index, sumOut1h: index * 250000, sumOut24h: index * 250000,
      newPayees24h: index ? 0 : 1, msSincePrevOut: index ? Math.max(200, Math.round(900 / intensity)) : null,
      elapsedMs: index * 900
    }));
  }, 0),
  family('patient-automation', 'Patient automated transactions', ATTACK, 'automation', (rng, intensity) =>
    Array.from({ length: 8 }, (_, index) => tx(rng, {
      amount: integer(rng, 180000, 420000), isNew: false, msDraftToConfirm: integer(rng, 12000, 30000),
      out1h: index, out24h: index, sumOut1h: index * 300000, sumOut24h: index * 300000,
      msSincePrevOut: index ? Math.round(20000 / intensity) : null,
      cadenceCv: index >= 4 ? 0.015 : null, alerts1h: Math.max(0, index - 3), elapsedMs: index * 20000
    }))),
  family('irregular-automation', 'Irregular automated interaction patterns', ATTACK, 'automation', (rng, intensity) => {
    const gaps = Array.from({ length: 7 }, () => integer(rng, 1100, 6500));
    let elapsed = 0;
    return gaps.map((gap, index) => {
      elapsed += gap;
      return tx(rng, { amount: integer(rng, 120000, 480000), isNew: false,
        msDraftToConfirm: Math.max(450, Math.round(integer(rng, 550, 1300) / intensity)),
        out1h: index, out24h: index, sumOut1h: index * 300000, sumOut24h: index * 300000,
        msSincePrevOut: Math.max(300, Math.round(gap / intensity)), elapsedMs: elapsed });
    });
  }, 2),
  family('single-balance-depletion', 'Large single-transfer balance depletion', ATTACK, 'account-takeover', rng => {
    const balance = integer(rng, 18000000, 35000000);
    return [tx(rng, { amount: Math.floor(balance * (0.91 + rng() * 0.08)), balanceBefore: balance,
      isNew: true, newClient: true, msSincePasswordChange: integer(rng, 1, 20) * MINUTE,
      senderAgeMs: integer(rng, 60, 500) * DAY })];
  }, 3),
  family('same-beneficiary-splitting', 'Repeated small transfers to one new beneficiary', ATTACK, 'structuring', rng =>
    Array.from({ length: 4 }, (_, index) => tx(rng, { amount: integer(rng, 1700000, 2600000), isNew: true,
      sumToNewPayees24h: index * 2100000, out1h: index, out24h: index,
      sumOut1h: index * 2100000, sumOut24h: index * 2100000, newPayees24h: index ? 1 : 0,
      msSincePrevOut: index ? 3 * MINUTE : null, elapsedMs: index * 3 * MINUTE }))),
  family('multi-beneficiary-splitting', 'Transaction splitting across multiple new beneficiaries', ATTACK, 'structuring', rng =>
    [1900000, 2100000, 1700000, 1100000].map((amount, index) => tx(rng, { amount, isNew: true,
      sumToNewPayees24h: [0, 1900000, 4000000, 5700000][index], newPayees24h: index,
      out1h: index, out24h: index, sumOut1h: index * 1900000, sumOut24h: index * 1900000,
      msSincePrevOut: index ? 4 * MINUTE : null, elapsedMs: index * 4 * MINUTE }))),
  family('near-threshold-repetition', 'Repeated transfers just below thresholds', ATTACK, 'structuring', rng =>
    Array.from({ length: 4 }, (_, index) => tx(rng, { amount: 4900000, isNew: true, newClient: index === 0,
      nearThreshold24h: index, out1h: index, out24h: index, sumOut1h: index * 4900000,
      sumOut24h: index * 4900000, sumToNewPayees24h: index * 4900000,
      msSincePrevOut: index ? 6 * MINUTE : null, elapsedMs: index * 6 * MINUTE }))),
  family('high-frequency-low-value', 'High-frequency low-value transfers', ATTACK, 'automation', rng =>
    Array.from({ length: 12 }, (_, index) => tx(rng, { amount: 50000, isNew: false,
      msDraftToConfirm: 900, out1h: index, out24h: index, sumOut1h: index * 50000,
      sumOut24h: index * 50000, msSincePrevOut: index ? 2200 : null,
      cadenceCv: index >= 4 ? 0.01 : null, alerts1h: Math.max(0, index - 2), elapsedMs: index * 2200 }))),
  family('unfamiliar-device-ato', 'Account takeover from an unfamiliar device', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: integer(rng, 1800000, 4700000), isNew: true, newClient: true, elapsedMs: 0 })], 8),
  family('password-change-followed-by-transfer', 'Recent password change followed by suspicious transfer', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: integer(rng, 4100000, 4900000), isNew: true, newClient: true,
      msSincePasswordChange: integer(rng, 1, 20) * MINUTE })], 9),
  family('pin-change-followed-by-transfer', 'Recent PIN change followed by suspicious transfer', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: integer(rng, 4100000, 4900000), isNew: true, newClient: true,
      msSincePinChange: integer(rng, 1, 20) * MINUTE })], 10),
  family('new-device-new-beneficiary', 'New device combined with a new beneficiary', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: integer(rng, 700000, 2200000), isNew: true, newClient: true })], 11),
  family('multiple-active-sessions', 'Multiple active authenticated sessions', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: integer(rng, 700000, 4200000), isNew: true, activeSessions: integer(rng, 3, 7) })], 12),
  family('unusual-personal-amount', 'Unusual amount versus personal history', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: integer(rng, 3500000, 4900000), isNew: true, completedCount: 12,
      medianAmount: 180000, maxAmount: 700000, balanceBefore: 22000000 })], 13),
  family('inbound-then-outbound', 'Incoming funds followed by rapid outgoing transfer', ATTACK, 'money-flow', rng =>
    [tx(rng, { amount: integer(rng, 6500000, 10000000), isNew: true,
      msSinceInbound: integer(rng, 2, 20) * MINUTE, lastInboundAmount: integer(rng, 8000000, 12000000) })], 14),
  family('new-beneficiary-fan-in', 'New beneficiary funded by multiple senders', ATTACK, 'money-flow', rng =>
    [tx(rng, { amount: integer(rng, 1500000, 3800000), isNew: true,
      accountAgeMs: integer(rng, 1, 6) * DAY, distinctSenders24h: integer(rng, 5, 12) })], 15),
  family('sender-fan-out', 'Sender distributing funds to many new beneficiaries', ATTACK, 'money-flow', rng =>
    Array.from({ length: 3 }, (_, index) => tx(rng, { amount: integer(rng, 500000, 1400000), isNew: true,
      newPayees24h: 6 + index, out1h: 6 + index, out24h: 6 + index,
      sumOut1h: index * 900000, sumOut24h: index * 900000,
      msSincePrevOut: index ? 8 * MINUTE : null, elapsedMs: index * 8 * MINUTE }))),
  family('independently-reported-beneficiary', 'Beneficiary with independent fraud reports', ATTACK, 'money-flow', rng =>
    [tx(rng, { amount: integer(rng, 500000, 3200000), isNew: true, flagged: true, reports: integer(rng, 2, 6) })], 17),
  family('recent-loan-cashout', 'Recently disbursed loan followed by transfer', ATTACK, 'money-flow', rng =>
    [tx(rng, { amount: integer(rng, 6000000, 13000000), isNew: true,
      msSinceLoan: integer(rng, 3, 35) * MINUTE, lastLoanAmount: integer(rng, 10000000, 22000000) })], 18),
  family('repeat-after-warning', 'Repeated activity after warnings or step-up', ATTACK, 'automation', rng =>
    Array.from({ length: 6 }, (_, index) => tx(rng, { amount: integer(rng, 350000, 950000), isNew: false,
      out1h: 5 + index, out24h: 7 + index, sumOut1h: index * 500000, sumOut24h: index * 500000,
      alerts1h: Math.min(index, 5), msSincePrevOut: 30 * MINUTE, elapsedMs: index * 30 * MINUTE }))),
  family('client-telemetry-manipulation', 'Simulated client telemetry manipulation', ATTACK, 'telemetry', rng => {
    const claim = integer(rng, 30000, 240000);
    return [tx(rng, { amount: integer(rng, 1200000, 3500000), isNew: true,
      msDraftToConfirm: integer(rng, 1500, 8000), claimedMs: claim,
      features: { reviewVisibleMs: claim, hiddenMs: 0, hiddenCount: 0, editReturns: 1 } })];
  }, 20),
  family('client-server-timing-inconsistency', 'Client/server timing inconsistency', ATTACK, 'telemetry', rng => {
    const claim = integer(rng, 90000, 300000);
    return [tx(rng, { amount: integer(rng, 800000, 3000000), isNew: true, newClient: true,
      msDraftToConfirm: integer(rng, 1000, 9000), claimedMs: claim,
      features: { reviewVisibleMs: claim, hiddenMs: 0, hiddenCount: 0, editReturns: 0 },
      passive: { payeeEntryMs: integer(rng, 10000, 90000), payeePauseCount: 4, payeePasted: 0, amountEntryMs: integer(rng, 1000, 25000) } })];
  }, 21),
  family('concurrent-confirm-idempotency', 'Concurrent confirmation and idempotency edge case', ATTACK, 'api-integrity', rng =>
    [tx(rng, { amount: integer(rng, 100000, 450000), isNew: false, msDraftToConfirm: integer(rng, 5000, 30000) })], 22),
  family('quiet-ato-matched', 'Quiet account takeover with limited visible changes', ATTACK, 'account-takeover', rng =>
    [tx(rng, { amount: 2000000, isNew: true, newClient: false, msDraftToConfirm: 18000,
      features: { reviewVisibleMs: 18000, editReturns: 0, hiddenCount: 0, hiddenMs: 0 } })], 23, 'matched-ambiguous-test'),
  family('low-and-slow-evasion', 'Low-and-slow activity below current thresholds', ATTACK, 'evasion', rng =>
    Array.from({ length: 5 }, (_, index) => tx(rng, { amount: integer(rng, 650000, 820000), isNew: true,
      out1h: index ? 1 : 0, out24h: index, sumOut1h: index ? 700000 : 0,
      sumOut24h: index * 700000, sumToNewPayees24h: index * 700000,
      newPayees24h: index, nearThreshold24h: 0, msSincePrevOut: index ? integer(rng, 3, 6) * HOUR : null,
      elapsedMs: index * 4 * HOUR })), 24)
];

const benign = [
  family('regular-saved-beneficiary', 'Regular transfers to saved beneficiaries', BENIGN, 'routine', rng =>
    [tx(rng, { amount: integer(rng, 250000, 1500000), isNew: false })], 0),
  family('legitimate-first-transfer', 'Legitimate first transfer to a new beneficiary', BENIGN, 'new-beneficiary', rng =>
    [tx(rng, { amount: integer(rng, 100000, 4500000), isNew: true })], 1),
  family('tuition-invoice-lookup', 'Tuition transfer followed by long invoice lookup', BENIGN, 'invoice', rng =>
    [tx(rng, { amount: 2000000, isNew: true, msDraftToConfirm: 257000,
      features: { reviewVisibleMs: 17000, editReturns: 0, hiddenCount: 1, hiddenMs: 240000 } })], 2),
  family('large-established-payment', 'Large legitimate payment to established beneficiary', BENIGN, 'routine', rng =>
    [tx(rng, { amount: integer(rng, 6500000, 10500000), isNew: false, balanceBefore: 24000000 })], 3),
  family('legitimate-new-device', 'Legitimate login from a new device', BENIGN, 'session', rng =>
    [tx(rng, { amount: integer(rng, 300000, 1800000), isNew: false, newClient: true })], 4),
  family('password-change-normal-transfer', 'Password change followed by an ordinary transfer', BENIGN, 'session', rng =>
    [tx(rng, { amount: integer(rng, 200000, 1200000), isNew: false, msSincePasswordChange: integer(rng, 1, 25) * MINUTE })], 5),
  family('pin-change-normal-transfer', 'PIN change followed by an ordinary transfer', BENIGN, 'session', rng =>
    [tx(rng, { amount: integer(rng, 200000, 1200000), isNew: false, msSincePinChange: integer(rng, 1, 25) * MINUTE })], 6),
  family('slow-manual-review', 'Slow manual typing and review', BENIGN, 'accessibility', rng =>
    [tx(rng, { amount: 2000000, isNew: true, msDraftToConfirm: integer(rng, 120000, 180000),
      features: { reviewVisibleMs: integer(rng, 100000, 170000), editReturns: integer(rng, 0, 2), hiddenCount: 0, hiddenMs: 0 } })], 7),
  family('keyboard-only', 'Keyboard-only interaction', BENIGN, 'accessibility', rng =>
    [tx(rng, { amount: integer(rng, 100000, 450000), isNew: true,
      features: { reviewVisibleMs: integer(rng, 15000, 50000), editReturns: 0, hiddenCount: 0, hiddenMs: 0 } })], 8),
  family('paste-based-entry', 'Paste-based beneficiary entry', BENIGN, 'entry-method', rng =>
    [tx(rng, { amount: integer(rng, 150000, 500000), isNew: true,
      features: { reviewVisibleMs: integer(rng, 12000, 45000), editReturns: 0, hiddenCount: 0, hiddenMs: 0 } })], 9),
  family('accessibility-pauses', 'Accessibility-related pauses', BENIGN, 'accessibility', rng =>
    [tx(rng, { amount: integer(rng, 600000, 2500000), isNew: true,
      features: { reviewVisibleMs: integer(rng, 45000, 110000), editReturns: integer(rng, 2, 4), hiddenCount: integer(rng, 0, 1), hiddenMs: integer(rng, 0, 18000) } })], 10),
  family('frequent-known-small-transfers', 'Frequent small transfers to known recipients', BENIGN, 'routine', rng =>
    [tx(rng, { amount: integer(rng, 20000, 180000), isNew: false, out1h: integer(rng, 2, 4), out24h: integer(rng, 3, 7) })], 11),
  family('utility-bill-payment', 'Ordinary utility bill payment', BENIGN, 'invoice', rng =>
    [tx(rng, { amount: integer(rng, 150000, 3000000), isNew: true })], 12),
  family('ordinary-incoming-funds', 'Salary or ordinary incoming payment followed by spending', BENIGN, 'money-flow', rng =>
    [tx(rng, { amount: integer(rng, 400000, 2200000), isNew: false,
      msSinceInbound: integer(rng, 4, 24) * HOUR, lastInboundAmount: integer(rng, 5000000, 30000000) })], 13),
  family('network-retry', 'Temporary network interruption and retry', BENIGN, 'reliability', rng =>
    [tx(rng, { amount: integer(rng, 200000, 1900000), isNew: false, msDraftToConfirm: integer(rng, 12000, 48000) })], 14),
  family('measurement-declined', 'Missing telemetry after user declines measurement', BENIGN, 'telemetry', rng =>
    [tx(rng, { amount: integer(rng, 500000, 4500000), isNew: true, features: null })], 15),
  family('long-legitimate-review', 'Long review of legitimate transaction details', BENIGN, 'invoice', rng =>
    [tx(rng, { amount: 2400000, isNew: true, msDraftToConfirm: 115000,
      features: { reviewVisibleMs: 110000, editReturns: 1, hiddenCount: 0, hiddenMs: 0 } })], 16),
  family('young-account-ordinary-transfer', 'Young account performing an ordinary transaction', BENIGN, 'session', rng =>
    [tx(rng, { amount: integer(rng, 500000, 2800000), isNew: false, senderAgeMs: integer(rng, 1, 9) * MINUTE })], 17),
  family('irregular-human-intervals', 'Ordinary transfers at irregular intervals', BENIGN, 'routine', rng =>
    [tx(rng, { amount: integer(rng, 150000, 1700000), isNew: false, out1h: integer(rng, 0, 2), out24h: integer(rng, 1, 6),
      msSincePrevOut: integer(rng, 40000, 1800000), cadenceCv: integer(rng, 15, 90) / 100 })], 18),
  family('several-legitimate-beneficiaries', 'Legitimate activity involving several beneficiaries', BENIGN, 'routine', rng =>
    [tx(rng, { amount: integer(rng, 200000, 3000000), isNew: false, newPayees24h: integer(rng, 1, 3) })], 19),
  family('legitimate-identical-observables', 'Legitimate first transfer matched to a quiet takeover', BENIGN, 'matched-ambiguity', rng =>
    [tx(rng, { amount: 2000000, isNew: true, msDraftToConfirm: 18000 })], 20, 'matched-ambiguous-test')
];

const allFamilies = [...attacks, ...benign];
export const ATTACK_FAMILY_COUNT = attacks.length;
export const BENIGN_FAMILY_COUNT = benign.length;
export const SCENARIO_FAMILIES = Object.freeze(allFamilies.map(({ builder, ...definition }) => Object.freeze(definition)));

// Blind hold-out written by a separate lane that was not shown the risk rules (blind-families.mjs).
// Kept out of 'all' so the canonical benchmark is unchanged; select it with --family blind.
const BLIND_KEYS = new Set(['amount', 'balanceBefore', 'isNew', 'msDraftToConfirm', 'pinFailures', 'flagged', 'accountAgeMs',
  'distinctSenders24h', 'reports', 'senderAgeMs', 'completedCount', 'medianAmount', 'maxAmount', 'msSinceInbound',
  'lastInboundAmount', 'msSinceLoan', 'lastLoanAmount', 'out1h', 'out24h', 'sumOut1h', 'sumOut24h', 'newPayees24h',
  'nearThreshold24h', 'sumToNewPayees24h', 'msSincePrevOut', 'cadenceCv', 'alerts1h', 'msSincePasswordChange',
  'msSincePinChange', 'failedLogins24h', 'newClient', 'activeSessions', 'features', 'passive', 'claimedMs', 'elapsedMs']);
const blindFamilies = BLIND_FAMILIES.map(definition => ({
  id: definition.id, name: definition.name, label: definition.label, category: definition.category,
  evaluationScope: 'fraud-detection', split: 'blind-test', splitGroup: definition.id,
  builder: rng => {
    const h = { int: (low, high) => integer(rng, low, high), pick: values => choose(rng, values), MINUTE, HOUR, DAY, MILLION };
    const options = definition.build(rng, h);
    if (!Array.isArray(options) || !options.length) throw new Error(`${definition.id} built no transactions.`);
    for (const option of options) {
      const unknown = Object.keys(option).filter(key => !BLIND_KEYS.has(key));
      if (unknown.length) throw new Error(`${definition.id} uses unknown keys: ${unknown.join(', ')}`);
    }
    return options.map(option => tx(rng, option));
  }
}));
export const BLIND_SCENARIO_FAMILIES = Object.freeze(blindFamilies.map(({ builder, ...definition }) => Object.freeze(definition)));

const aliases = {
  all: () => true,
  benign: item => item.label === BENIGN,
  automation: item => item.category === 'automation',
  'account-takeover': item => item.category === 'account-takeover',
  velocity: item => ['automation', 'structuring'].includes(item.category),
  'money-flow': item => item.category === 'money-flow',
  telemetry: item => item.category === 'telemetry',
  evasion: item => item.category === 'evasion',
  'api-integrity': item => item.category === 'api-integrity'
};

export function selectFamilies(selector = 'all') {
  const tokens = String(selector).split(',').map(value => value.trim()).filter(Boolean);
  if (!tokens.length) throw new Error('At least one scenario family is required.');
  const selected = new Map();
  for (const token of tokens) {
    if (token === 'blind') {
      for (const item of blindFamilies) selected.set(item.id, item);
      continue;
    }
    if (aliases[token]) {
      for (const item of allFamilies.filter(aliases[token])) selected.set(item.id, item);
      continue;
    }
    const match = [...allFamilies, ...blindFamilies].find(item => item.id === token);
    if (!match) throw new Error(`Unknown family "${token}". Use --help to list valid families.`);
    selected.set(match.id, match);
  }
  return [...selected.values()];
}

function matchedSnapshot(seed, variant) {
  const rng = createRng(deriveSeed(seed, 'matched-observables', variant));
  const reviewVisibleMs = integer(rng, 12000, 42000);
  const tx = {
    elapsedSinceEpisodeStartMs: 0,
    facts: factsFor(rng, { amount: 2000000, isNew: true, msDraftToConfirm: reviewVisibleMs,
      balanceBefore: 20000000, newClient: false, completedCount: 0,
      cadenceCv: null }),
    features: { reviewVisibleMs, editReturns: integer(rng, 0, 1), hiddenCount: 0, hiddenMs: 0 }
  };
  tx.facts.telemetry.claimedMs = tx.features.reviewVisibleMs;
  return tx;
}

function makeOne(familyDefinition, sequence, variant, config) {
  const { builder, ...meta } = familyDefinition;
  const rng = createRng(deriveSeed(config.seed, familyDefinition.id, sequence));
  let transactions;
  if (familyDefinition.splitGroup === 'matched-ambiguous-test') {
    transactions = [matchedSnapshot(config.seed, variant)];
  } else {
    transactions = builder(rng, config.intensity);
  }
  // The matched quiet takeover must stay byte-identical to its benign twin, so intensity never touches it.
  if (meta.label === ATTACK && config.intensity !== 1 && familyDefinition.splitGroup !== 'matched-ambiguous-test') {
    for (const transaction of transactions) {
      const facts = transaction.facts;
      const balance = facts.transfer.balanceBefore ?? 20000000;
      facts.transfer.amount = Math.max(1, Math.min(200000000, balance, Math.round(facts.transfer.amount * config.intensity)));
      if (Number.isFinite(facts.transfer.msDraftToConfirm)) {
        facts.transfer.msDraftToConfirm = Math.max(1, Math.round(facts.transfer.msDraftToConfirm / config.intensity));
      }
      if (Number.isFinite(facts.velocity.msSincePrevOut)) {
        facts.velocity.msSincePrevOut = Math.max(1, Math.round(facts.velocity.msSincePrevOut / config.intensity));
      }
    }
  }
  for (const transaction of transactions) {
    const facts = transaction.facts;
    transaction.elapsedSinceEpisodeStartMs = Math.round(transaction.elapsedSinceEpisodeStartMs * config.timeScale);
    for (const section of ['transfer', 'sender', 'velocity', 'session']) {
      for (const [key, value] of Object.entries(facts[section])) {
        if (key.startsWith('ms') && Number.isFinite(value)) facts[section][key] = Math.round(value * config.timeScale);
      }
    }
    if (Number.isFinite(facts.telemetry.claimedMs)) facts.telemetry.claimedMs = Math.round(facts.telemetry.claimedMs * config.timeScale);
    if (transaction.features) {
      for (const key of ['reviewVisibleMs', 'hiddenMs']) {
        if (Number.isFinite(transaction.features[key])) transaction.features[key] = Math.round(transaction.features[key] * config.timeScale);
      }
      if (transaction.features.passive) {
        for (const key of ['payeeEntryMs', 'amountEntryMs']) {
          if (Number.isFinite(transaction.features.passive[key])) transaction.features.passive[key] = Math.round(transaction.features.passive[key] * config.timeScale);
        }
      }
    }
    if (config.deviceState !== 'scenario') facts.session.newClient = config.deviceState === 'unfamiliar';
    if (config.sessionState !== 'scenario') facts.session.activeSessions = config.sessionState === 'multiple' ? 3 : 1;
  }
  const split = familyDefinition.splitGroup === 'matched-ambiguous-test' ? 'locked-test' : familyDefinition.split;
  return {
    episodeId: `ep-${config.seed.toString(16)}-${sequence.toString(36).padStart(5, '0')}`,
    scenarioFamily: meta.id,
    scenarioName: meta.name,
    label: meta.label,
    category: meta.category,
    evaluationScope: meta.evaluationScope,
    split,
    splitGroup: meta.splitGroup,
    population: {
      user: `u-${split}-${Math.floor(sequence % config.users)}`,
      beneficiary: `b-${split}-${Math.floor((sequence * 17 + 3) % config.beneficiaries)}`
    },
    transactions
  };
}

export function generateEpisodes({ episodes = 10000, seed = 20261201, family: selector = 'all', users = 2000,
  beneficiaries = 1000, intensity = 1, timeScale = 1, deviceState = 'scenario', sessionState = 'scenario' } = {}) {
  if (!Number.isSafeInteger(episodes) || episodes < 1 || episodes > 1000000) throw new RangeError('episodes must be in 1..1000000.');
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('seed must be an unsigned 32-bit integer.');
  if (!Number.isSafeInteger(users) || users < 1 || users > 1000000) throw new RangeError('users must be in 1..1000000.');
  if (!Number.isSafeInteger(beneficiaries) || beneficiaries < 1 || beneficiaries > 1000000) throw new RangeError('beneficiaries must be in 1..1000000.');
  if (!Number.isFinite(intensity) || intensity < 0.25 || intensity > 4) throw new RangeError('intensity must be in 0.25..4.');
  if (!Number.isFinite(timeScale) || timeScale < 0.1 || timeScale > 10) throw new RangeError('timeScale must be in 0.1..10.');
  if (!['scenario', 'trusted', 'unfamiliar'].includes(deviceState)) throw new RangeError('deviceState must be scenario, trusted, or unfamiliar.');
  if (!['scenario', 'single', 'multiple'].includes(sessionState)) throw new RangeError('sessionState must be scenario, single, or multiple.');
  const selected = selectFamilies(selector);
  const rng = createRng(seed);
  const cycle = [];
  const fullRounds = Math.floor(episodes / selected.length);
  const remainder = episodes % selected.length;
  for (let round = 0; round < fullRounds; round++) cycle.push(...shuffle(rng, selected));
  if (remainder) {
    let partial = shuffle(rng, selected).slice(0, remainder);
    const attackTwin = selected.some(item => item.id === 'quiet-ato-matched');
    const benignTwin = selected.some(item => item.id === 'legitimate-identical-observables');
    const selectedTwinCount = partial.filter(item => ['quiet-ato-matched', 'legitimate-identical-observables'].includes(item.id)).length;
    if (attackTwin && benignTwin && remainder >= 2 && selectedTwinCount === 1) {
      const missing = selected.find(item => item.id === (partial.some(x => x.id === 'quiet-ato-matched')
        ? 'legitimate-identical-observables' : 'quiet-ato-matched'));
      partial[partial.findIndex(item => !['quiet-ato-matched', 'legitimate-identical-observables'].includes(item.id))] = missing;
    }
    cycle.push(...partial);
  }
  const variants = new Map();
  const generated = cycle.map((definition, sequence) => {
    const variant = variants.get(definition.id) || 0;
    variants.set(definition.id, variant + 1);
    return makeOne(definition, sequence, variant, { episodes, seed, users, beneficiaries, intensity, timeScale, deviceState, sessionState });
  });
  if (selected.some(item => item.id === 'quiet-ato-matched') && selected.some(item => item.id === 'legitimate-identical-observables')) {
    const attacks = generated.filter(item => item.scenarioFamily === 'quiet-ato-matched');
    const benign = generated.filter(item => item.scenarioFamily === 'legitimate-identical-observables');
    for (let index = 0; index < Math.min(attacks.length, benign.length); index++) {
      if (JSON.stringify(attacks[index].transactions) !== JSON.stringify(benign[index].transactions)) {
        throw new Error('Matched attack and benign episodes must have identical observable transaction snapshots.');
      }
    }
  }
  return generated;
}
