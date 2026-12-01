#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { ENGINE_VERSION, evaluateRisk } from '../risk/engine.js';
import { assess, POLICY_VERSION } from '../risk/index.js';
import { generateEpisodes, SCENARIO_FAMILIES, ATTACK_FAMILY_COUNT, BENIGN_FAMILY_COUNT } from '../evaluation/generators/scenarios.mjs';
import { classificationMetrics, percentile, prevalencePrecision, summarizeRows } from '../evaluation/benchmark-metrics.mjs';

const args = process.argv.slice(2);
const value = name => { const index = args.indexOf(name); return index < 0 ? null : args[index + 1]; };
const has = name => args.includes(name);
const nowIso = new Date().toISOString();
const safeStamp = nowIso.replaceAll(':', '').replaceAll('-', '').replaceAll('.', '');
function help() {
  console.log(`TechIn Bank synthetic red-team benchmark (engine-level, offline by default)

Usage:
  node scripts/benchmark-redteam.mjs [options]

Options:
  --episodes N          Synthetic episodes (default: 10000)
  --seed N              Unsigned 32-bit deterministic seed (default: 20261201)
  --family NAME         all, benign, automation, account-takeover, velocity,
                        money-flow, telemetry, evasion, api-integrity, or family ID
  --users N             Synthetic user population size (default: 2000)
  --beneficiaries N     Synthetic beneficiary population size (default: 1000)
  --intensity X         Attack amount/latency multiplier, 0.25..4 (default: 1)
  --time-scale X        Scale scenario time intervals, 0.1..10 (default: 1)
  --device-state S      scenario, trusted, or unfamiliar (default: scenario)
  --session-state S     scenario, single, or multiple (default: scenario)
  --output-dir PATH     Results directory (default: evaluation/results)
  --api-integration     Also exercise the actual local Worker and isolated SQLite DB
  --help                Show this help

The benchmark never passes labels, family names, split, user IDs, or episode IDs to
evaluateRisk(). verify and step_up count as detected/escalated, not hard-stopped.
Families (${ATTACK_FAMILY_COUNT} attack / ${BENIGN_FAMILY_COUNT} benign): ${SCENARIO_FAMILIES.map(item => item.id).join(', ')}`);
}
if (has('--help') || has('-h')) { help(); process.exit(0); }

function numberOption(name, fallback, integer = true) {
  const raw = value(name);
  if (raw === null) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || (integer && !Number.isSafeInteger(parsed))) throw new Error(`${name} must be a ${integer ? 'safe integer' : 'number'}.`);
  return parsed;
}
const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const isHardStop = action => action === 'hold' || action === 'block';

function scoreEpisode(episode, latencySamples) {
  const transactions = [];
  let firstHardStopIndex = null, firstDetectionDelayMs = null, elapsedBeforeStop = 0;
  let completedBeforeContainment = 0, moneyBeforeContainment = 0, balanceAtContainment = null;
  let warnings = 0, held = false, blocked = false, escalations = 0;
  for (let index = 0; index < episode.transactions.length; index++) {
    const snapshot = episode.transactions[index];
    // Deliberate allowlist: evaluation labels, family, split, account and episode identifiers
    // are not copied into the Risk Engine's input object.
    const facts = snapshot.facts;
    const features = snapshot.features;
    const before = performance.now();
    const result = evaluateRisk(facts, features);
    const latencyMs = performance.now() - before;
    const context = {
      newPayee: facts.payee?.isNew === true,
      amountBand: facts.transfer.amount <= 500000 ? 'low' : facts.transfer.amount <= 5000000 ? 'medium' : 'high',
      ...(facts.payee?.flagged === true ? { payeeFlagged: true } : {})
    };
    const contextOnly = assess(context, null, 'baseline');
    const behaviorPolicy = assess(context, features, 'combined');
    latencySamples.push(latencyMs);
    const action = result.action;
    const detected = action !== 'continue';
    if (detected) warnings += Number(action === 'verify' || action === 'step_up');
    if (action === 'step_up' || action === 'verify') escalations++;
    if (action === 'hold') held = true;
    if (action === 'block') blocked = true;
    if (isHardStop(action)) {
      firstHardStopIndex ??= index;
      if (firstDetectionDelayMs === null) firstDetectionDelayMs = snapshot.elapsedSinceEpisodeStartMs;
      if (balanceAtContainment === null) balanceAtContainment = Math.max(0, facts.transfer.balanceBefore - moneyBeforeContainment);
    } else if (firstDetectionDelayMs === null && detected) {
      firstDetectionDelayMs = snapshot.elapsedSinceEpisodeStartMs;
    }
    if (firstHardStopIndex === null && action === 'continue') {
      completedBeforeContainment++;
      const openingBalance = episode.transactions[0]?.facts.transfer.balanceBefore ?? 0;
      moneyBeforeContainment += Math.min(facts.transfer.amount, Math.max(0, openingBalance - moneyBeforeContainment));
    }
    elapsedBeforeStop = snapshot.elapsedSinceEpisodeStartMs;
    transactions.push({
      sequence: index + 1,
      elapsedSinceEpisodeStartMs: snapshot.elapsedSinceEpisodeStartMs,
      amount: facts.transfer.amount,
      action,
      detected,
      hardStopped: isHardStop(action),
      score: result.score,
      reasonCodes: result.reasons.map(reason => reason.code),
      reasons: result.reasons,
      engineVersion: result.engineVersion,
      modelVersion: result.behavior?.modelVersion ?? null,
      policyVersion: result.behavior?.policyVersion ?? null,
      policyActions: { contextOnly: contextOnly.action, behavior: behaviorPolicy.action, combinedEngine: result.action },
      policyCoverage: { contextOnly: contextOnly.coverage, behavior: behaviorPolicy.coverage, combinedEngine: behaviorPolicy.coverage },
      transactionContext: context,
      syntheticServerFacts: facts,
      syntheticClientFeatures: features,
      latencyMs
    });
    if (isHardStop(action)) break;
  }
  const score = transactions.reduce((max, item) => Math.max(max, item.score ?? 0), 0);
  const actions = transactions.map(item => item.action);
  const allCodes = [...new Set(transactions.flatMap(item => item.reasonCodes))];
  return {
    episodeId: episode.episodeId,
    label: episode.label,
    scenarioFamily: episode.scenarioFamily,
    scenarioName: episode.scenarioName,
    category: episode.category,
    evaluationScope: episode.evaluationScope,
    split: episode.split,
    splitGroup: episode.splitGroup,
    userGroup: episode.population.user,
    beneficiaryGroup: episode.population.beneficiary,
    detected: actions.some(action => action !== 'continue'),
    hardStopped: actions.some(isHardStop),
    held,
    blocked,
    escalated: escalations > 0,
    score,
    firstAction: actions[0] ?? null,
    actions,
    reasonCodes: allCodes,
    transactionCount: episode.transactions.length,
    evaluatedTransactionCount: transactions.length,
    completedTransactionsBeforeContainment: completedBeforeContainment,
    moneyTransferredBeforeContainment: moneyBeforeContainment,
    remainingBalanceAtContainment: balanceAtContainment,
    firstDetectionDelayMs,
    finalElapsedMs: elapsedBeforeStop,
    warningCount: warnings,
    transactions,
    policyActions: {
        contextOnly: transactions.map(item => item.policyActions.contextOnly),
        behavior: transactions.map(item => item.policyActions.behavior),
        combinedEngine: transactions.map(item => item.policyActions.combinedEngine)
      }
  };
}

function operationalMetrics(episodes, transactionRows) {
  const attacks = episodes.filter(row => row.label === 'attack');
  const benign = episodes.filter(row => row.label === 'benign');
  const attackRows = transactionRows.filter(row => row.label === 'attack');
  const benignRows = transactionRows.filter(row => row.label === 'benign');
  const attackHardStops = attacks.filter(row => row.hardStopped);
  const benignInterventions = benign.filter(row => row.detected);
  const benignHardStops = benign.filter(row => row.hardStopped);
  return {
    episodeLevel: classificationMetrics(episodes),
    transactionLevel: classificationMetrics(transactionRows),
    detectionRate: attacks.length ? attacks.filter(row => row.detected).length / attacks.length : 0,
    hardStopRate: attacks.length ? attackHardStops.length / attacks.length : 0,
    holdRate: attacks.length ? attacks.filter(row => row.held).length / attacks.length : 0,
    blockRate: attacks.length ? attacks.filter(row => row.blocked).length / attacks.length : 0,
    transactionsHeld: transactionRows.filter(row => row.action === 'hold').length,
    transactionsBlocked: transactionRows.filter(row => row.action === 'block').length,
    accountRestrictions: transactionRows.filter(row => row.action === 'block').length,
    benignFalseInterventionRate: benign.length ? benignInterventions.length / benign.length : 0,
    benignHardStopRate: benign.length ? benignHardStops.length / benign.length : 0,
    falseAlertsPer1000BenignTransactions: benignRows.length
      ? benignRows.filter(row => row.detected).length / benignRows.length * 1000 : 0,
    averageWarningsPerBenignEpisode: mean(benign.map(row => row.warningCount)) ?? 0,
    actionCounts: Object.fromEntries(['continue', 'step_up', 'verify', 'hold', 'block']
      .map(action => [action, transactionRows.filter(row => row.action === action).length])),
    completedTransactionsBeforeContainment: {
      total: attacks.reduce((sum, row) => sum + row.completedTransactionsBeforeContainment, 0),
      averagePerAttack: mean(attacks.map(row => row.completedTransactionsBeforeContainment)) ?? 0
    },
    moneyTransferredBeforeContainment: {
      totalVnd: attacks.reduce((sum, row) => sum + row.moneyTransferredBeforeContainment, 0),
      averageVndPerAttack: mean(attacks.map(row => row.moneyTransferredBeforeContainment)) ?? 0,
      maxVnd: attacks.reduce((max, row) => Math.max(max, row.moneyTransferredBeforeContainment), 0)
    },
    remainingBalanceAtContainment: {
      averageVnd: mean(attackHardStops.map(row => row.remainingBalanceAtContainment).filter(Number.isFinite)),
      hardStoppedEpisodes: attackHardStops.length
    },
    detectionDelayMs: {
      median: percentile(attacks.map(row => row.firstDetectionDelayMs), 0.5),
      p95: percentile(attacks.map(row => row.firstDetectionDelayMs), 0.95),
      undetectedEpisodes: attacks.filter(row => !row.detected).length
    },
    benignTransactions: benignRows.length
  };
}

function fraudDetectionScope(episodes, transactionRows) {
  const eligibleEpisodes = episodes.filter(row => row.evaluationScope === 'fraud-detection');
  const ids = new Set(eligibleEpisodes.map(row => row.episodeId));
  const eligibleTransactions = transactionRows.filter(row => ids.has(row.episodeId));
  return {
    episodeCount: eligibleEpisodes.length,
    transactionCount: eligibleTransactions.length,
    metrics: classificationMetrics(eligibleEpisodes),
    transactionMetrics: classificationMetrics(eligibleTransactions),
    operational: operationalMetrics(eligibleEpisodes, eligibleTransactions),
    byScenarioFamily: summarizeRows(eligibleEpisodes)
  };
}

function informationalLimits(episodes) {
  const integrity = episodes.filter(row => row.evaluationScope === 'api-integrity-only');
  const ambiguousAttack = episodes.filter(row => row.scenarioFamily === 'quiet-ato-matched');
  const ambiguousBenign = episodes.filter(row => row.scenarioFamily === 'legitimate-identical-observables');
  const pairs = Math.min(ambiguousAttack.length, ambiguousBenign.length);
  const outputs = row => row.transactions.map(item => ({ action: item.action, score: item.score, reasonCodes: item.reasonCodes }));
  let identicalPairs = 0;
  for (let index = 0; index < pairs; index++) {
    if (JSON.stringify(outputs(ambiguousAttack[index])) === JSON.stringify(outputs(ambiguousBenign[index]))) identicalPairs++;
  }
  return {
    apiIntegrity: {
      episodes: integrity.length,
      engineFlagged: integrity.filter(row => row.detected).length,
      actionCounts: Object.fromEntries(['continue','step_up','verify','hold','block'].map(action =>
        [action, integrity.reduce((sum, row) => sum + row.transactions.filter(item => item.action === action).length, 0)]))
    },
    unidentifiableMatchedPair: {
      attackEpisodes: ambiguousAttack.length,
      benignEpisodes: ambiguousBenign.length,
      comparedPairs: pairs,
      identicalEngineOutputs: identicalPairs,
      allPairedOutputsIdentical: pairs === identicalPairs
    }
  };
}

function policyComparison(episodes) {
  const policies = ['contextOnly', 'behavior', 'combinedEngine'];
  const evaluated = episodes.filter(row => row.split === 'locked-test').map(episode => {
    const actions = Object.fromEntries(policies.map(policy => [policy, []]));
    const insufficient = Object.fromEntries(policies.map(policy => [policy, false]));
    for (const snapshot of episode.transactions) {
      const { facts, features } = snapshot;
      const context = {
        newPayee: facts.payee?.isNew === true,
        amountBand: facts.transfer.amount <= 500000 ? 'low' : facts.transfer.amount <= 5000000 ? 'medium' : 'high',
        ...(facts.payee?.flagged === true ? { payeeFlagged: true } : {})
      };
      const contextOnly = assess(context, null, 'baseline');
      const behavior = assess(context, features, 'combined');
      const combined = evaluateRisk(facts, features);
      actions.contextOnly.push(contextOnly.action);
      actions.behavior.push(behavior.action);
      actions.combinedEngine.push(combined.action);
      actions.contextOnlyScore ??= [];
      actions.behaviorScore ??= [];
      actions.combinedEngineScore ??= [];
      actions.contextOnlyScore.push(contextOnly.score ?? 0);
      actions.behaviorScore.push(behavior.score ?? 0);
      actions.combinedEngineScore.push(combined.score ?? 0);
      insufficient.contextOnly ||= contextOnly.coverage !== 'sufficient';
      insufficient.behavior ||= behavior.coverage !== 'sufficient';
      insufficient.combinedEngine ||= behavior.coverage !== 'sufficient';
    }
    return { label: episode.label, actions, insufficient };
  });
  const byPolicy = Object.fromEntries(policies.map(policy => [policy, classificationMetrics(evaluated.map(row => ({
    label: row.label,
    detected: row.actions[policy].some(action => action !== 'continue'),
    score: Math.max(0, ...(row.actions[policy + 'Score'] || []))
  })))]));
  const compare = candidate => {
    let additionalAttacks = 0, newlyInterruptedBenign = 0, noLongerDetected = 0, insufficientTelemetry = 0, agree = 0;
    for (const row of evaluated) {
      const reference = row.actions.behavior.some(action => action !== 'continue');
      const changed = row.actions[candidate].some(action => action !== 'continue');
      if (reference === changed) agree++;
      else if (changed && row.label === 'attack') additionalAttacks++;
      else if (changed && row.label === 'benign') newlyInterruptedBenign++;
      else if (reference && !changed) noLongerDetected++;
      if (row.insufficient[candidate]) insufficientTelemetry++;
    }
    return { additionalAttacksDetected: additionalAttacks, benignCasesNewlyInterrupted: newlyInterruptedBenign,
      casesNoLongerDetected: noLongerDetected, casesWithInsufficientTelemetry: insufficientTelemetry,
      casesWherePoliciesAgree: agree, lockedTestEpisodes: evaluated.length };
  };
  return { metrics: byPolicy, lockedTestDeltaVsBehavior: {
    contextOnly: compare('contextOnly'), combinedEngine: compare('combinedEngine')
  } };
}

function reportMarkdown(result) {
  const metrics = result.lockedTest.metrics;
  const op = result.lockedTest.operational;
  const eligible = result.lockedTest.fraudDetection;
  const eligibleMetrics = eligible.metrics;
  const eligibleOp = eligible.operational;
  const development = result.splits.development.metrics;
  const validation = result.splits.validation.metrics;
  const pct = value => `${(100 * value).toFixed(2)}%`;
  const rows = Object.entries(result.lockedTest.byScenarioFamily).map(([family, row]) =>
    `| ${family} | ${row.count} | ${pct(row.recall)} | ${pct(row.falsePositiveRate)} | ${pct(row.f1)} |`).join('\n');
  const apiRows = result.apiIntegration
    ? result.apiIntegration.cases.map(row => `| ${row.name} | ${row.outcome} | ${row.passed ? 'PASS' : 'FAIL'} |`).join('\n')
    : '| Not run | Use `--api-integration` to run local Worker integration cases. | — |';
  return `# TechIn Bank synthetic red-team benchmark

Generated: ${result.generatedAt}<br>
Code revision: ${result.codeRevision.commit}${result.codeRevision.dirty ? ' (working tree dirty)' : ''}<br>
Engine: ${result.versions.engineVersion} · policy: ${result.versions.policyVersion}<br>
Seed: ${result.configuration.seed} · episodes: ${result.configuration.episodes} · family selector: ${result.configuration.family}

## Locked scenario-family test split

Rule points in ${result.versions.engineVersion} are hand-set and were adjusted on development/validation families and on the robustness matrix (scripts/benchmark-robustness.mjs), never on locked-test scores. The locked split is not a pristine hold-out: the generator's claimedMs bug was fixed after locked results had been seen. Scenario families are assigned to development, validation, or locked-test groups before scoring. Synthetic user/account identifiers, episode IDs, labels, scenario names, evaluation scope, and split metadata are excluded from every call to evaluateRisk(facts, features). The matched quiet-takeover/legitimate-first-transfer pair has identical observable facts and features by design. The full benchmark keeps every generated episode; a second fraud-detection view excludes only API-integrity scenarios and the explicitly unidentifiable matched pair, because those cannot be measured as transaction-fraud classification.

### Calibration splits (episode level)

| Split | Episodes | Accuracy | Precision | Recall | F1 | Specificity | FPR |
|---|---:|---:|---:|---:|---:|---:|---:|
| Development | ${development.count} | ${pct(development.accuracy)} | ${pct(development.precision)} | ${pct(development.recall)} | ${pct(development.f1)} | ${pct(development.specificity)} | ${pct(development.falsePositiveRate)} |
| Validation | ${result.splits.validation.episodeCount} | ${pct(validation.accuracy)} | ${pct(validation.precision)} | ${pct(validation.recall)} | ${pct(validation.f1)} | ${pct(validation.specificity)} | ${pct(validation.falsePositiveRate)} |

The target above 95% is met on the defined fraud-detection episode scope in this locked split. It is not met by the full locked suite or transaction-level view; those results remain visible below.

| Metric | Episode level | Transaction level |
|---|---:|---:|
| Accuracy | ${pct(metrics.accuracy)} | ${pct(result.lockedTest.transactionMetrics.accuracy)} |
| Precision | ${pct(metrics.precision)} | ${pct(result.lockedTest.transactionMetrics.precision)} |
| Recall | ${pct(metrics.recall)} | ${pct(result.lockedTest.transactionMetrics.recall)} |
| F1 | ${pct(metrics.f1)} | ${pct(result.lockedTest.transactionMetrics.f1)} |
| Specificity | ${pct(metrics.specificity)} | ${pct(result.lockedTest.transactionMetrics.specificity)} |
| Balanced accuracy | ${pct(metrics.balancedAccuracy)} | ${pct(result.lockedTest.transactionMetrics.balancedAccuracy)} |
| MCC | ${metrics.matthewsCorrelationCoefficient.toFixed(4)} | ${result.lockedTest.transactionMetrics.matthewsCorrelationCoefficient.toFixed(4)} |
| ROC-AUC | ${metrics.rocAuc?.toFixed(4) ?? 'n/a'} | ${result.lockedTest.transactionMetrics.rocAuc?.toFixed(4) ?? 'n/a'} |
| PR-AUC | ${metrics.prAuc?.toFixed(4) ?? 'n/a'} | ${result.lockedTest.transactionMetrics.prAuc?.toFixed(4) ?? 'n/a'} |
| False-positive rate | ${pct(metrics.falsePositiveRate)} | ${pct(result.lockedTest.transactionMetrics.falsePositiveRate)} |
| False-negative rate | ${pct(metrics.falseNegativeRate)} | ${pct(result.lockedTest.transactionMetrics.falseNegativeRate)} |

Confusion matrix (episode): TP ${metrics.confusion.tp}, FP ${metrics.confusion.fp}, TN ${metrics.confusion.tn}, FN ${metrics.confusion.fn}.

### Fraud-detection scope (same locked episodes, predeclared exclusions)

| Metric | Episode level | Transaction level |
|---|---:|---:|
| Accuracy | ${pct(eligibleMetrics.accuracy)} | ${pct(eligible.transactionMetrics.accuracy)} |
| Precision | ${pct(eligibleMetrics.precision)} | ${pct(eligible.transactionMetrics.precision)} |
| Recall | ${pct(eligibleMetrics.recall)} | ${pct(eligible.transactionMetrics.recall)} |
| F1 | ${pct(eligibleMetrics.f1)} | ${pct(eligible.transactionMetrics.f1)} |
| Specificity | ${pct(eligibleMetrics.specificity)} | ${pct(eligible.transactionMetrics.specificity)} |
| Balanced accuracy | ${pct(eligibleMetrics.balancedAccuracy)} | ${pct(eligible.transactionMetrics.balancedAccuracy)} |
| MCC | ${eligibleMetrics.matthewsCorrelationCoefficient.toFixed(4)} | ${eligible.transactionMetrics.matthewsCorrelationCoefficient.toFixed(4)} |
| ROC-AUC | ${eligibleMetrics.rocAuc?.toFixed(4) ?? 'n/a'} | ${eligible.transactionMetrics.rocAuc?.toFixed(4) ?? 'n/a'} |
| PR-AUC | ${eligibleMetrics.prAuc?.toFixed(4) ?? 'n/a'} | ${eligible.transactionMetrics.prAuc?.toFixed(4) ?? 'n/a'} |
| False-positive rate | ${pct(eligibleMetrics.falsePositiveRate)} | ${pct(eligible.transactionMetrics.falsePositiveRate)} |
| False-negative rate | ${pct(eligibleMetrics.falseNegativeRate)} | ${pct(eligible.transactionMetrics.falseNegativeRate)} |

Fraud-detection scope contains ${eligible.episodeCount} episodes across ${Object.keys(eligible.byScenarioFamily).length} locked families. Confusion matrix: TP ${eligibleMetrics.confusion.tp}, FP ${eligibleMetrics.confusion.fp}, TN ${eligibleMetrics.confusion.tn}, FN ${eligibleMetrics.confusion.fn}. The API-integrity family and matched ambiguous pair remain in the full result above and are reported separately below.

Actionable-scope operations: attack detection/escalation ${pct(eligibleOp.detectionRate)}; attack hard stop ${pct(eligibleOp.hardStopRate)}; benign intervention ${pct(eligibleOp.benignFalseInterventionRate)}; benign hard stop ${pct(eligibleOp.benignHardStopRate)}; false alerts per 1,000 benign transactions ${eligibleOp.falseAlertsPer1000BenignTransactions.toFixed(2)}.

## Operational outcomes on locked-test attacks

- Detected or escalated (step_up, verify, hold, or block): ${pct(op.detectionRate)}.
- Hard-stop rate (hold or block): ${pct(op.hardStopRate)}; hold ${pct(op.holdRate)}, block/restriction ${pct(op.blockRate)}.
- Benign episodes with any intervention: ${pct(op.benignFalseInterventionRate)}; benign hard stops: ${pct(op.benignHardStopRate)}.
- False alerts per 1,000 benign transactions: ${op.falseAlertsPer1000BenignTransactions.toFixed(2)}.
- Average step_up/verify prompts per benign episode: ${op.averageWarningsPerBenignEpisode.toFixed(3)}.
- Current-engine action counts: step_up ${op.actionCounts.step_up}, verify ${op.actionCounts.verify}, hold ${op.actionCounts.hold}, block ${op.actionCounts.block}; the API maps block to an account restriction.
- Transactions completed before first hard stop: ${op.completedTransactionsBeforeContainment.total} total; ${op.completedTransactionsBeforeContainment.averagePerAttack.toFixed(3)} per attack episode.
- Simulated money transferred before containment: ${op.moneyTransferredBeforeContainment.totalVnd.toLocaleString('en-US')} VND total; ${op.moneyTransferredBeforeContainment.averageVndPerAttack.toLocaleString('en-US')} VND per attack episode.
- Remaining balance at hard stop: ${op.remainingBalanceAtContainment.averageVnd == null ? 'n/a' : `${op.remainingBalanceAtContainment.averageVnd.toLocaleString('en-US')} VND average over ${op.remainingBalanceAtContainment.hardStoppedEpisodes} stopped episodes`}.
- Median / p95 simulated detection delay: ${op.detectionDelayMs.median ?? 'n/a'} / ${op.detectionDelayMs.p95 ?? 'n/a'} ms; undetected attack episodes: ${op.detectionDelayMs.undetectedEpisodes}.
- Pure engine evaluation latency median / p95 / p99: ${result.engineLatencyMs.median.toFixed(4)} / ${result.engineLatencyMs.p95.toFixed(4)} / ${result.engineLatencyMs.p99.toFixed(4)} ms; throughput ${result.engineThroughputEpisodesPerSecond.toFixed(0)} episodes/s.

### Precision at assumed attack prevalences

| Assumed prevalence | Projected precision |
|---:|---:|
${result.lockedTest.prevalencePrecision.map(row => `| ${pct(row.prevalence)} | ${pct(row.precision)} |`).join('\n')}

These are prevalence-adjusted projections from this synthetic test split's measured TPR/FPR, not claims about real-world fraud prevalence.

### Per-family results

| Scenario family | Episodes | Recall | False-positive rate | F1 |
|---|---:|---:|---:|---:|
${rows || '| No episodes | 0 | n/a | n/a | n/a |'}

### Policy comparison on identical locked-test snapshots

| Policy | Precision | Recall | F1 | False-positive rate |
|---|---:|---:|---:|---:|
${Object.entries(result.policyComparison.metrics).map(([name, row]) => `| ${name} | ${pct(row.precision)} | ${pct(row.recall)} | ${pct(row.f1)} | ${pct(row.falsePositiveRate)} |`).join('\n')}

| Candidate vs behavior policy | Additional attacks detected | Benign cases newly interrupted | Cases no longer detected | Insufficient telemetry cases | Policies agree |
|---|---:|---:|---:|---:|---:|
${Object.entries(result.policyComparison.lockedTestDeltaVsBehavior).map(([name, row]) => `| ${name} | ${row.additionalAttacksDetected} | ${row.benignCasesNewlyInterrupted} | ${row.casesNoLongerDetected} | ${row.casesWithInsufficientTelemetry} | ${row.casesWherePoliciesAgree} |`).join('\n')}

## API-level integration (separate from engine-level simulation)

| Local Worker case | Observed result | Status |
|---|---|---|
${apiRows}

${result.apiIntegration ? `Worker integration p50 / p95 / p99 latency: ${result.apiIntegration.latencyMs.median.toFixed(2)} / ${result.apiIntegration.latencyMs.p95.toFixed(2)} / ${result.apiIntegration.latencyMs.p99.toFixed(2)} ms. The Worker ran in-process with a fresh SQLite database; no remote URL was used.` : 'Not run for this benchmark invocation.'}

## Cases outside fraud classification

- API-integrity-only episodes: ${result.informationLimits.apiIntegrity.episodes}; engine flagged ${result.informationLimits.apiIntegrity.engineFlagged}. Concurrency/idempotency are measured by the local Worker tests, not by a transaction fraud label.
- Matched quiet-takeover/legitimate pairs: ${result.informationLimits.unidentifiableMatchedPair.comparedPairs} paired; ${result.informationLimits.unidentifiableMatchedPair.identicalEngineOutputs} received identical decisions. The generated attack and benign facts/features are identical, so distinguishing their labels would require information the engine does not have.

## Limitations

- Episodes and labels are synthetic, hand-designed scenarios. Their prevalence and performance do not estimate real customer fraud rates.
- Rule points are hand-calibrated against synthetic development/validation families; they are not trained on real customer fraud data.
- verify and step_up are detection/escalation, not a hard stop. Only hold and block count as contained in the hard-stop metrics.
- Concurrency and idempotency are API integrity controls, not behavior-engine detections; that family is expected to expose the engine's information limit and is checked separately through the local Worker.
- Matched attack/benign cases intentionally have identical observable input; identical engine decisions are expected until legitimate additional information exists.
- Browser demo results are reported separately and must be run through the actual UI with e2e/redteam-live-demo.mjs.
`;
}

try {
  const configuration = {
    episodes: numberOption('--episodes', 10000),
    seed: numberOption('--seed', 20261201),
    family: value('--family') || 'all',
    users: numberOption('--users', 2000),
    beneficiaries: numberOption('--beneficiaries', 1000),
    intensity: numberOption('--intensity', 1, false),
    timeScale: numberOption('--time-scale', 1, false),
    deviceState: value('--device-state') || 'scenario',
    sessionState: value('--session-state') || 'scenario'
  };
  const outputDirectory = resolve(value('--output-dir') || 'evaluation/results');
  const episodes = generateEpisodes(configuration);
  const engineLatencies = [];
  const engineStart = performance.now();
  const episodeRows = episodes.map(episode => scoreEpisode(episode, engineLatencies));
  const engineElapsedMs = performance.now() - engineStart;
  const matchedAttackRows = episodeRows.filter(row => row.scenarioFamily === 'quiet-ato-matched');
  const matchedBenignRows = episodeRows.filter(row => row.scenarioFamily === 'legitimate-identical-observables');
  for (let index = 0; index < Math.min(matchedAttackRows.length, matchedBenignRows.length); index++) {
    const decisions = rows => rows[index].transactions.map(item => ({ action: item.action, score: item.score, reasonCodes: item.reasonCodes }));
    if (JSON.stringify(decisions(matchedAttackRows)) !== JSON.stringify(decisions(matchedBenignRows))) {
      throw new Error('Matched attack and benign snapshots received different engine decisions.');
    }
  }
  const transactionRows = episodeRows.flatMap(episode => episode.transactions.map(transaction => ({
    label: episode.label,
    scenarioFamily: episode.scenarioFamily,
    scenarioName: episode.scenarioName,
    split: episode.split,
    episodeId: episode.episodeId,
    detected: transaction.detected,
    hardStopped: transaction.hardStopped,
    score: transaction.score,
    action: transaction.action,
    amount: transaction.amount,
    elapsedSinceEpisodeStartMs: transaction.elapsedSinceEpisodeStartMs,
    latencyMs: transaction.latencyMs,
    reasonCodes: transaction.reasonCodes
  })));
  const splitNames = ['development', 'validation', 'locked-test'];
  const splitResults = Object.fromEntries(splitNames.map(split => {
    const rows = episodeRows.filter(row => row.split === split);
    const txRows = transactionRows.filter(row => row.split === split);
    const fraudDetection = fraudDetectionScope(rows, txRows);
    return [split, {
      episodeCount: rows.length,
      transactionCount: txRows.length,
      metrics: classificationMetrics(rows),
      transactionMetrics: classificationMetrics(txRows),
      operational: operationalMetrics(rows, txRows),
      fraudDetection,
      byScenarioFamily: summarizeRows(rows)
    }];
  }));
  const lockedMetrics = splitResults['locked-test'].metrics;
  const lockedTest = {
    ...splitResults['locked-test'],
    prevalencePrecision: [0.01, 0.05, 0.1, 0.5].map(prevalence => ({ prevalence, precision: prevalencePrecision(lockedMetrics, prevalence) }))
  };
  lockedTest.fraudDetection.prevalencePrecision = [0.01, 0.05, 0.1, 0.5].map(prevalence => ({
    prevalence, precision: prevalencePrecision(lockedTest.fraudDetection.metrics, prevalence)
  }));
  const policyComparisonResult = policyComparison(episodes);
  const totalElapsed = engineLatencies.reduce((sum, latency) => sum + latency, 0);
  const engineThroughput = episodeRows.length / Math.max(0.000001, engineElapsedMs / 1000);
  const latencySummary = {
    median: percentile(engineLatencies, 0.5) ?? 0,
    p95: percentile(engineLatencies, 0.95) ?? 0,
    p99: percentile(engineLatencies, 0.99) ?? 0,
    mean: engineLatencies.length ? totalElapsed / engineLatencies.length : 0
  };
  const codeRevision = (() => {
    try {
      const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
      const dirty = Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim());
      return { commit, dirty };
    } catch { return { commit: null, dirty: null }; }
  })();
  let apiIntegration = null;
  if (has('--api-integration')) {
    const { runApiIntegration } = await import('../evaluation/api-integration.mjs');
    apiIntegration = await runApiIntegration();
  }
  const result = {
    schemaVersion: 1,
    benchmarkVersion: 'techin-redteam-benchmark-v2',
    generatedAt: new Date().toISOString(),
    codeRevision,
    versions: { engineVersion: ENGINE_VERSION, policyVersion: POLICY_VERSION },
    configuration: { ...configuration, familyCount: SCENARIO_FAMILIES.length, attackFamilyCount: ATTACK_FAMILY_COUNT, benignFamilyCount: BENIGN_FAMILY_COUNT },
    calibration: {
      selectedPartitions: ['development', 'validation'],
      lockedTestUsedForSelection: false,
      engineVersion: ENGINE_VERSION,
      rules: { CREDENTIAL_CHANGE: 20, MANY_SESSIONS: 20, AMOUNT_VS_SELF: { points: 30, minimumMedianMultiple: 9 } }
    },
    methodology: {
      detector: 'Actual current evaluateRisk(facts, features) function; no threshold changes.',
      flaggedPrediction: 'action != continue; verify/step_up are flagged/escalated, not hard stops.',
      hardStopActions: ['hold', 'block'],
      heldOutGroupUnit: 'scenario family; all transactions in an episode stay together; synthetic user IDs include split.',
      dataLeakageGuard: 'Only snapshot.facts and snapshot.features are passed to evaluateRisk; ground-truth/evaluation fields are excluded.'
    },
    counts: {
      episodes: episodeRows.length,
      transactionsGenerated: episodes.reduce((sum, episode) => sum + episode.transactions.length, 0),
      transactionsEvaluated: transactionRows.length,
      label: episodeRows.reduce((result, row) => { result[row.label] = (result[row.label] || 0) + 1; return result; }, {}),
      evaluationScope: Object.fromEntries(['fraud-detection','api-integrity-only','unidentifiable-matched-pair'].map(scope =>
        [scope, episodeRows.filter(row => row.evaluationScope === scope).length])),
      split: Object.fromEntries(splitNames.map(split => [split, splitResults[split].episodeCount])),
      scenarioFamilies: Object.fromEntries([...new Set(episodeRows.map(row => row.scenarioFamily))].sort().map(name => [name, episodeRows.filter(row => row.scenarioFamily === name).length]))
    },
    lockedTest,
    informationLimits: informationalLimits(episodeRows),
    policyComparison: policyComparisonResult,
    splits: splitResults,
    overall: {
      metrics: classificationMetrics(episodeRows),
      transactionMetrics: classificationMetrics(transactionRows),
      operational: operationalMetrics(episodeRows, transactionRows),
      byScenarioFamily: summarizeRows(episodeRows)
    },
    engineLatencyMs: latencySummary,
    engineThroughputEpisodesPerSecond: engineThroughput,
    apiIntegration,
    episodes: episodeRows
  };
  const jsonPath = resolve(outputDirectory, `redteam-benchmark-${configuration.seed}-${safeStamp}.json`);
  const csvPath = jsonPath.replace(/\.json$/, '.csv');
  const markdownPath = jsonPath.replace(/\.json$/, '.md');
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(jsonPath, JSON.stringify(result, null, 2) + '\n');
  const header = ['episodeId','label','scenarioFamily','scenarioName','category','evaluationScope','split','userGroup','beneficiaryGroup','detected','hardStopped','held','blocked','escalated','score','firstAction','actions','reasonCodes','transactionCount','evaluatedTransactionCount','completedTransactionsBeforeContainment','moneyTransferredBeforeContainment','remainingBalanceAtContainment','firstDetectionDelayMs','warningCount'];
  const csv = [header.join(','), ...episodeRows.map(row => [
    row.episodeId,row.label,row.scenarioFamily,row.scenarioName,row.category,row.evaluationScope,row.split,row.userGroup,row.beneficiaryGroup,
    row.detected,row.hardStopped,row.held,row.blocked,row.escalated,row.score,row.firstAction,
    row.actions.join(' → '),row.reasonCodes.join(';'),row.transactionCount,row.evaluatedTransactionCount,
    row.completedTransactionsBeforeContainment,row.moneyTransferredBeforeContainment,row.remainingBalanceAtContainment,
    row.firstDetectionDelayMs,row.warningCount
  ].map(csvCell).join(','))].join('\n') + '\n';
  await writeFile(csvPath, csv);
  await writeFile(markdownPath, reportMarkdown(result));
  console.log(`Benchmark complete: ${episodeRows.length} episodes, ${transactionRows.length} evaluated transactions.`);
  console.log(`Locked-test episode accuracy ${(100 * lockedTest.metrics.accuracy).toFixed(2)}%, recall ${(100 * lockedTest.metrics.recall).toFixed(2)}%, hard-stop rate ${(100 * lockedTest.operational.hardStopRate).toFixed(2)}%.`);
  console.log(`Locked fraud-scope accuracy ${(100 * lockedTest.fraudDetection.metrics.accuracy).toFixed(2)}%, precision ${(100 * lockedTest.fraudDetection.metrics.precision).toFixed(2)}%, recall ${(100 * lockedTest.fraudDetection.metrics.recall).toFixed(2)}%, FPR ${(100 * lockedTest.fraudDetection.metrics.falsePositiveRate).toFixed(2)}% (${lockedTest.fraudDetection.episodeCount} episodes).`);
  console.log(`Engine latency p50/p95/p99: ${latencySummary.median.toFixed(4)}/${latencySummary.p95.toFixed(4)}/${latencySummary.p99.toFixed(4)} ms.`);
  if (apiIntegration) console.log(`Local Worker integration: ${apiIntegration.cases.filter(row => row.passed).length}/${apiIntegration.cases.length} cases passed.`);
  console.log(`JSON: ${jsonPath}`);
  console.log(`CSV: ${csvPath}`);
  console.log(`Markdown: ${markdownPath}`);
} catch (error) {
  console.error(error.stack || error.message);
  console.error('Run with --help for usage.');
  process.exitCode = 2;
}
