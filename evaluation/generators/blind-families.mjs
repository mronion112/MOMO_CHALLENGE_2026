// Blind typology-based fixtures. No risk implementation or benchmark inputs used.
// All identities and money are synthetic. Each episode has one sender.
const money = (h, lo, hi) => h.int(lo, hi) * 1000;
const chance = (rng, p) => rng() < p;

function customer(h) {
  const medianAmount = money(h, 100, 5000);
  return {
    senderAgeMs: h.int(90, 2500) * h.DAY,
    completedCount: h.int(15, 1200),
    medianAmount,
    maxAmount: medianAmount * h.int(3, 18),
    msSincePasswordChange: null,
    msSincePinChange: null,
    failedLogins24h: 0,
    newClient: false,
    activeSessions: h.int(1, 3),
  };
}

function interaction(rng, h, kind = 'ordinary') {
  const slow = kind === 'assisted';
  const scripted = kind === 'scripted';
  const reviewVisibleMs = scripted ? h.int(100, 1800) :
    slow ? h.int(20000, 180000) : h.int(1500, 45000);
  const hiddenCount = scripted ? 0 : h.int(0, slow ? 5 : 3);
  const hiddenMs = hiddenCount * h.int(1000, slow ? 90000 : 25000);
  const passive = {
    payeeEntryMs: scripted ? h.int(50, 700) : h.int(1000, slow ? 70000 : 24000),
    payeePauseCount: scripted ? 0 : h.int(0, slow ? 9 : 4),
    payeePasted: chance(rng, 0.55) ? 1 : 0,
    amountEntryMs: scripted ? h.int(50, 400) : h.int(500, slow ? 40000 : 12000),
  };
  return {
    msDraftToConfirm: reviewVisibleMs + hiddenMs + passive.payeeEntryMs + passive.amountEntryMs +
      (scripted ? h.int(250, 2500) : h.int(4000, slow ? 120000 : 55000)),
    pinFailures: scripted ? 0 : h.pick([0, 0, 0, 1, 2]),
    features: chance(rng, 0.18) ? null : {
      reviewVisibleMs, editReturns: scripted ? 0 : h.int(0, slow ? 5 : 2),
      hiddenCount, hiddenMs,
    },
    passive,
  };
}

function recipient(h, fresh = true) {
  return {
    isNew: fresh,
    accountAgeMs: h.int(3, 2200) * h.DAY,
    distinctSenders24h: h.int(0, 30),
    reports: 0,
    flagged: false,
  };
}

// `key` is private fixture bookkeeping, never passed to the engine. Repeated
// keys identify the same payee. There is no earlier outgoing activity in the
// preceding day; completedCount describes older history. All rows are assumed
// completed when constructing later rows; no engine decisions are consulted.
function episode(h, base, steps) {
  // A realizable older history: all but one transfer equal medianAmount,
  // with one at maxAmount. Its majority persists throughout this episode.
  const priorCount = Math.max(base.completedCount, 2 * steps.length + 3);
  const total = steps.reduce((sum, step) => sum + step.tx.amount, 0);
  let balance = Math.max(base.balanceBefore || 0, total + money(h, 50, 25000));
  const history = [];
  const seen = new Set();
  let elapsed = 0;
  return steps.map((step, index) => {
    // Transfers are serial: the next draft begins after the prior confirmation.
    if (index) elapsed += step.gap + step.tx.msDraftToConfirm;
    const recent = window => history.filter(row => elapsed - row.time < window);
    const hour = recent(h.HOUR);
    const day = recent(h.DAY);
    const sum = rows => rows.reduce((value, row) => value + row.amount, 0);
    const gaps = history.slice(1).map((row, i) => row.time - history[i].time);
    const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
    const cadenceCv = history.length < 5 ? null :
      Math.sqrt(gaps.reduce((a, gap) => a + (gap - mean) ** 2, 0) / gaps.length) / mean;
    const firstPaid = step.tx.isNew && !seen.has(step.key);
    const row = {
      ...base, ...step.tx,
      isNew: firstPaid,
      balanceBefore: balance,
      completedCount: priorCount + index,
      senderAgeMs: base.senderAgeMs + elapsed,
      accountAgeMs: step.tx.accountAgeMs + elapsed,
      elapsedMs: elapsed,
      out1h: hour.length, out24h: day.length,
      sumOut1h: sum(hour), sumOut24h: sum(day),
      newPayees24h: new Set(day.filter(item => item.firstPaid).map(item => item.key)).size,
      sumToNewPayees24h: sum(day.filter(item => item.newDuringEpisode)),
      nearThreshold24h: 0,
      msSincePrevOut: index ? elapsed - history[index - 1].time : 3 * h.DAY,
      cadenceCv, alerts1h: 0,
    };
    for (const field of ['msSinceInbound', 'msSinceLoan', 'msSincePasswordChange', 'msSincePinChange']) {
      if (base[field] != null) row[field] = base[field] + elapsed;
    }
    // The older history keeps the median fixed; the maximum includes every
    // new completed transfer.
    row.maxAmount = Math.max(base.maxAmount, ...history.map(item => item.amount));
    balance -= row.amount;
    history.push({ time: elapsed, amount: row.amount, key: step.key,
      firstPaid, newDuringEpisode: firstPaid || history.some(item => item.key === step.key && item.firstPaid) });
    seen.add(step.key);
    return row;
  });
}

function step(rng, h, key, amount, payee, kind = 'ordinary', gap = 0, extra = {}) {
  return { key, gap, tx: { amount, ...payee, ...interaction(rng, h, kind), ...extra } };
}

export const BLIND_FAMILIES = [
  {
    id: 'blind-official-safe-account', name: 'Coached official impersonation',
    label: 'attack', category: 'social-engineering',
    rationale: 'A fake police, tax or bank officer coaches a Vietnamese customer into moving money to a supposed safe account. Amounts span household savings and interaction is deliberately human, including pauses during the call.',
    build(rng, h) {
      const payee = recipient(h);
      return episode(h, customer(h), Array.from({ length: h.int(1, 3) }, (_, i) =>
        step(rng, h, 'safe-account', money(h, 1500, 65000), payee, 'assisted', h.int(2, 45) * h.MINUTE)));
    },
  },
  {
    id: 'blind-task-profit-reinvestment', name: 'Task scam after small profits',
    label: 'attack', category: 'social-engineering',
    rationale: 'A task or investment platform first pays a small profit, then requests deposits to unlock commissions. Deposits grow relative to the bait payment, with ordinary customer deliberation and occasional replacement collection accounts.',
    build(rng, h) {
      const bait = money(h, 50, 600);
      const base = { ...customer(h), msSinceInbound: h.int(10, 240) * h.MINUTE, lastInboundAmount: bait };
      const payees = [recipient(h), recipient(h)];
      const seed = money(h, 300, 2500);
      return episode(h, base, Array.from({ length: h.int(2, 4) }, (_, i) => {
        const key = i === 0 ? 0 : 1;
        return step(rng, h, key, seed * (i + 1) ** 2, payees[key], 'ordinary', h.int(20, 240) * h.MINUTE);
      }));
    },
  },
  {
    id: 'blind-loved-one-emergency', name: 'Trusted contact emergency scam',
    label: 'attack', category: 'social-engineering',
    rationale: 'An impersonated relative or online romantic partner asks for urgent hospital or travel money to a new account. One or two plausible household payments may carry no device or beneficiary reputation warning.',
    build(rng, h) {
      const payee = recipient(h);
      return episode(h, customer(h), Array.from({ length: h.int(1, 2) }, () =>
        step(rng, h, 'contact', money(h, 500, 35000), payee, 'ordinary', h.int(5, 180) * h.MINUTE)));
    },
  },
  {
    id: 'blind-sim-otp-takeover', name: 'SIM swap or stolen OTP takeover',
    label: 'attack', category: 'account-takeover',
    rationale: 'An attacker uses a stolen OTP or replacement SIM to access an established account from another device. Some takeovers reset credentials while others use existing credentials, and cashout sizes vary with available savings.',
    build(rng, h) {
      const base = { ...customer(h), newClient: true, failedLogins24h: h.int(0, 7),
        activeSessions: h.int(1, 4),
        msSincePasswordChange: chance(rng, 0.5) ? h.int(3, 180) * h.MINUTE : null,
        msSincePinChange: chance(rng, 0.35) ? h.int(2, 120) * h.MINUTE : null };
      return episode(h, base, Array.from({ length: h.int(1, 4) }, (_, i) =>
        step(rng, h, i, money(h, 700, 45000), recipient(h), 'ordinary', h.int(1, 35) * h.MINUTE)));
    },
  },
  {
    id: 'blind-remote-support-control', name: 'Remote support app cashout',
    label: 'attack', category: 'account-takeover',
    rationale: 'A fake support agent controls the victim’s existing phone through a remote access app. The trusted device and realistic input timings conceal the takeover; app switching and edits reflect the remote support session.',
    build(rng, h) {
      const payee = recipient(h);
      return episode(h, { ...customer(h), newClient: false }, Array.from({ length: h.int(1, 3) }, () =>
        step(rng, h, 'operator', money(h, 1000, 55000), payee, 'assisted', h.int(1, 20) * h.MINUTE)));
    },
  },
  {
    id: 'blind-mule-forwarding-chain', name: 'Mule collection and forwarding',
    label: 'attack', category: 'mule',
    rationale: 'A mule forwards collected victim funds to collection hubs that receive money from many senders. The schema exposes only the sender’s latest inbound payment, so earlier victim receipts are represented by opening funds rather than invented sender fan-in fields.',
    build(rng, h) {
      const incoming = money(h, 3000, 60000);
      const base = { ...customer(h), senderAgeMs: h.int(7, 1100) * h.DAY,
        msSinceInbound: h.int(2, 150) * h.MINUTE, lastInboundAmount: incoming,
        balanceBefore: incoming + money(h, 1000, 90000) };
      const hub = { ...recipient(h), distinctSenders24h: h.int(8, 140),
        reports: h.pick([0, 0, 0, 1, 2]), flagged: chance(rng, 0.08) };
      return episode(h, base, Array.from({ length: h.int(2, 6) }, () =>
        step(rng, h, 'hub', money(h, 800, 26000), hub, 'ordinary', h.int(4, 100) * h.MINUTE)));
    },
  },
  {
    id: 'blind-coerced-loan-cashout', name: 'Coerced loan proceeds transfer',
    label: 'attack', category: 'social-engineering',
    rationale: 'A scammer persuades the customer to take a loan and send proceeds as a verification fee or investment deposit. Consumer loan amounts and delays span immediate pressure through several hours of coaching.',
    build(rng, h) {
      const loan = money(h, 5000, 100000);
      const amount = Math.floor(loan * (0.35 + rng() * 0.6));
      return episode(h, { ...customer(h), balanceBefore: loan + money(h, 100, 12000),
        msSinceLoan: h.int(5, 480) * h.MINUTE, lastLoanAmount: loan },
      [step(rng, h, 'loan-recipient', amount, recipient(h), 'assisted')]);
    },
  },
  {
    id: 'blind-scripted-micro-probes', name: 'Scripted micro transfer probing',
    label: 'attack', category: 'automation',
    rationale: 'A script uses small transfers to probe compromised payment access before monetization, analogous to card testing. Both jittered and regular runs are included; only some scripts falsify reported interaction duration.',
    build(rng, h) {
      const fixedGap = h.int(1, 25) * 1000;
      const regular = chance(rng, 0.5);
      const fake = chance(rng, 0.5);
      return episode(h, customer(h), Array.from({ length: h.int(6, 22) }, (_, i) =>
        step(rng, h, i, money(h, 1, 90), recipient(h), 'scripted',
          regular ? fixedGap : h.int(1, 180) * 1000,
          fake ? { claimedMs: h.int(15000, 90000) } : {})));
    },
  },
  {
    id: 'blind-salary-day-payroll', name: 'Small employer salary batch',
    label: 'benign', category: 'routine',
    rationale: 'A Vietnamese small employer pays staff manually on salary day, including new hires. Monthly wages produce a concentrated batch and a large balance without requiring business API access.',
    build(rng, h) {
      return episode(h, customer(h), Array.from({ length: h.int(6, 24) }, (_, i) =>
        step(rng, h, i, money(h, 3500, 24000), recipient(h, chance(rng, 0.3)), 'ordinary', h.int(5, 100) * 1000)));
    },
  },
  {
    id: 'blind-first-rent-or-tuition', name: 'First rent deposit or tuition',
    label: 'benign', category: 'routine',
    rationale: 'A customer pays a new landlord’s deposit or a school’s tuition invoice for the first time. Several months of rent or a term’s tuition can exceed usual spending; schools may receive many transfers on a deadline day.',
    build(rng, h) {
      const school = chance(rng, 0.5);
      const payee = { ...recipient(h), distinctSenders24h: school ? h.int(20, 350) : h.int(0, 10) };
      return episode(h, customer(h), [step(rng, h, 'invoice', money(h, 6000, 120000), payee)]);
    },
  },
  {
    id: 'blind-replacement-phone', name: 'Replacement phone and account recovery',
    label: 'benign', category: 'session',
    rationale: 'After a phone breaks, its owner signs in on a replacement, sometimes resetting a forgotten password or PIN. A normal bill or family transfer follows soon after recovery, with possible failed login attempts.',
    build(rng, h) {
      return episode(h, { ...customer(h), newClient: true, failedLogins24h: h.int(0, 6),
        activeSessions: h.int(1, 3), msSincePasswordChange: h.int(5, 360) * h.MINUTE,
        msSincePinChange: chance(rng, 0.5) ? h.int(3, 180) * h.MINUTE : null },
      [step(rng, h, 'bill', money(h, 200, 25000), recipient(h, chance(rng, 0.4)))]);
    },
  },
  {
    id: 'blind-assisted-accessible-payment', name: 'Slow accessible transfer workflow',
    label: 'benign', category: 'accessibility',
    rationale: 'An elderly or visually impaired customer reviews details with a screen reader or trusted helper. Long pauses, app hiding, corrections and occasional PIN errors reflect accessibility needs rather than intent.',
    build(rng, h) {
      return episode(h, customer(h), [step(rng, h, 'household', money(h, 100, 20000),
        recipient(h, chance(rng, 0.5)), 'assisted')]);
    },
  },
  {
    id: 'blind-shop-supplier-round', name: 'Shop owner supplier payment round',
    label: 'benign', category: 'routine',
    rationale: 'A shop owner settles supplier invoices after collecting sales proceeds. Mixed invoice sizes, fresh suppliers and busy collection accounts can resemble mule forwarding while remaining ordinary commerce.',
    build(rng, h) {
      const receipt = money(h, 1000, 70000);
      return episode(h, { ...customer(h), msSinceInbound: h.int(1, 120) * h.MINUTE,
        lastInboundAmount: receipt, balanceBefore: receipt },
      Array.from({ length: h.int(5, 16) }, (_, i) => step(rng, h, i, money(h, 500, 48000),
        { ...recipient(h, chance(rng, 0.45)), distinctSenders24h: h.int(5, 100) },
        'ordinary', h.int(1, 40) * h.MINUTE)));
    },
  },
  {
    id: 'blind-breach-notice-password-change', name: 'Precautionary password reset',
    label: 'benign', category: 'session',
    rationale: 'A customer changes credentials after a general breach notice and continues planned transfers. Recovery can happen on either an existing or new browser, and a legitimate large payment need not wait until the next day.',
    build(rng, h) {
      return episode(h, { ...customer(h), msSincePasswordChange: h.int(1, 240) * h.MINUTE,
        newClient: chance(rng, 0.3), failedLogins24h: h.int(0, 4) },
      Array.from({ length: h.int(1, 3) }, (_, i) => step(rng, h, i, money(h, 300, 50000),
        recipient(h, chance(rng, 0.4)), 'ordinary', h.int(5, 100) * h.MINUTE)));
    },
  },
  {
    id: 'blind-tet-family-gifts', name: 'Tet gifts to extended family',
    label: 'benign', category: 'routine',
    rationale: 'A customer sends Tet lucky money to relatives, including younger family members receiving their first bank transfers. Round denominations and repeated amounts create a natural batch with many first-time payees.',
    build(rng, h) {
      return episode(h, customer(h), Array.from({ length: h.int(7, 28) }, (_, i) =>
        step(rng, h, i, h.pick([100, 200, 500, 1000, 2000, 5000]) * 1000,
          recipient(h, chance(rng, 0.7)), 'ordinary', h.int(5, 240) * 1000)));
    },
  },
  {
    id: 'blind-legitimate-loan-purchase', name: 'Loan funded household purchase',
    label: 'benign', category: 'routine',
    rationale: 'A borrower pays a motorbike dealer or home repair contractor after loan disbursement, sometimes sending a small verification transfer first. Large prompt cashout and a new recipient reflect a planned purchase financed by the loan.',
    build(rng, h) {
      const loan = money(h, 15000, 120000);
      const payee = { ...recipient(h), distinctSenders24h: h.int(2, 60) };
      const steps = [];
      if (chance(rng, 0.6)) steps.push(step(rng, h, 'merchant', money(h, 1, 50), payee));
      steps.push(step(rng, h, 'merchant', Math.floor(loan * (0.55 + rng() * 0.4)), payee,
        'ordinary', h.int(2, 45) * h.MINUTE));
      return episode(h, { ...customer(h), balanceBefore: loan + money(h, 100, 15000),
        msSinceLoan: h.int(3, 360) * h.MINUTE, lastLoanAmount: loan }, steps);
    },
  },
];
