#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { BENIGN_FAMILY_COUNT, ATTACK_FAMILY_COUNT, SCENARIO_FAMILIES, generateEpisodes } from '../evaluation/generators/scenarios.mjs';

const args = process.argv.slice(2);
const value = name => { const index = args.indexOf(name); return index < 0 ? null : args[index + 1]; };
const has = name => args.includes(name);
function help() {
  console.log(`TechIn Bank synthetic red-team episode generator (offline; no API calls)

Usage:
  node scripts/redteam-batch.mjs [options]

Options:
  --episodes N       Episodes to generate (default: 10000, max: 1000000)
  --seed N           Unsigned 32-bit deterministic seed (default: 20261201)
  --family NAME      all, benign, automation, account-takeover, velocity,
                     money-flow, telemetry, evasion, api-integrity, or a family ID
  --users N          Synthetic user population size (default: 2000)
  --beneficiaries N  Synthetic beneficiary population size (default: 1000)
  --intensity X      Attack amount/latency multiplier, 0.25..4 (default: 1)
  --time-scale X     Scale scenario time intervals, 0.1..10 (default: 1)
  --device-state S   scenario, trusted, or unfamiliar (default: scenario)
  --session-state S  scenario, single, or multiple (default: scenario)
  --output PATH      JSONL output path (default: evaluation/results/redteam-scenarios-<seed>.jsonl)
  --help             Show this help

Families: ${SCENARIO_FAMILIES.map(item => item.id).join(', ')}
Coverage: ${ATTACK_FAMILY_COUNT} attack families, ${BENIGN_FAMILY_COUNT} benign families.
Labels and family metadata remain outside the Risk Engine input.`);
}
if (has('--help') || has('-h')) { help(); process.exit(0); }

function numberOption(name, fallback, integer = true) {
  const raw = value(name);
  if (raw === null) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || (integer && !Number.isSafeInteger(parsed))) throw new Error(`${name} must be a ${integer ? 'safe integer' : 'number'}.`);
  return parsed;
}

try {
  const episodes = numberOption('--episodes', 10000);
  const seed = numberOption('--seed', 20261201);
  const users = numberOption('--users', 2000);
  const beneficiaries = numberOption('--beneficiaries', 1000);
  const intensity = numberOption('--intensity', 1, false);
  const timeScale = numberOption('--time-scale', 1, false);
  const deviceState = value('--device-state') || 'scenario';
  const sessionState = value('--session-state') || 'scenario';
  const family = value('--family') || 'all';
  const output = resolve(value('--output') || `evaluation/results/redteam-scenarios-${seed}.jsonl`);
  const generated = generateEpisodes({ episodes, seed, family, users, beneficiaries, intensity, timeScale, deviceState, sessionState });
  const counts = generated.reduce((result, episode) => {
    result.labels[episode.label] = (result.labels[episode.label] || 0) + 1;
    result.families[episode.scenarioFamily] = (result.families[episode.scenarioFamily] || 0) + 1;
    result.splits[episode.split] = (result.splits[episode.split] || 0) + 1;
    return result;
  }, { labels: {}, families: {}, splits: {} });
  const metadata = {
    schemaVersion: 1,
    generatorVersion: 'techin-redteam-generator-v2',
    seed,
    episodes,
    family,
    users,
    beneficiaries,
    intensity,
    timeScale,
    deviceState,
    sessionState,
    generatedAt: new Date().toISOString(),
    counts,
    labelIsolation: 'Scenario labels and family identifiers are evaluation metadata, never Risk Engine inputs.'
  };
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, generated.map(episode => JSON.stringify(episode)).join('\n') + '\n');
  await writeFile(`${output}.meta.json`, JSON.stringify(metadata, null, 2) + '\n');
  console.log(`Generated ${episodes.toLocaleString('en-US')} episodes across ${Object.keys(counts.families).length} families.`);
  console.log(`Attack families: ${ATTACK_FAMILY_COUNT}; benign families: ${BENIGN_FAMILY_COUNT}.`);
  console.log(`Split counts: ${JSON.stringify(counts.splits)}.`);
  console.log(`Data: ${output}`);
  console.log(`Manifest: ${output}.meta.json`);
} catch (error) {
  console.error(error.message);
  console.error('Run with --help for usage.');
  process.exitCode = 2;
}
