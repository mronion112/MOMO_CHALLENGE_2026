// Robustness matrix for the red-team benchmark: same engine, shifted scenario conditions.
// Prints a Markdown table of fraud-detection-scope recall and false-positive rate per split,
// the families each shift breaks, and how many episodes sit within 10 points of the step_up line.
//   node scripts/benchmark-robustness.mjs [--episodes 10000] [--seed 20261201]
import { evaluateRisk, ENGINE_VERSION, LADDER } from '../risk/engine.js';
import { generateEpisodes } from '../evaluation/generators/scenarios.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
const episodes = arg('--episodes', 10000), seed = arg('--seed', 20261201);
const STEP_UP = LADDER.find(([, action]) => action === 'step_up')[0];
const SPLITS = ['development', 'validation', 'locked-test'];

const CONFIGS = [
  ['Mặc định', {}],
  ['Seed 1', { seed: 1 }],
  ['Seed 777', { seed: 777 }],
  ['Tấn công nhỏ và chậm hơn (×0,5)', { intensity: 0.5 }],
  ['Tấn công ×0,75', { intensity: 0.75 }],
  ['Tấn công mạnh hơn (×2)', { intensity: 2 }],
  ['Thời gian giãn ×3', { timeScale: 3 }],
  ['Mọi giao dịch từ thiết bị quen', { deviceState: 'trusted' }],
  ['Mọi giao dịch từ thiết bị lạ', { deviceState: 'unfamiliar' }],
  ['Mọi khách có 3 phiên đăng nhập', { sessionState: 'multiple' }]
];

// Mirrors scoreEpisode in benchmark-redteam.mjs: transactions run in order and stop at the first hold/block.
function score(episode) {
  let detected = false, max = 0;
  for (const tx of episode.transactions) {
    const result = evaluateRisk(tx.facts, tx.features);
    max = Math.max(max, result.score);
    if (result.action !== 'continue') detected = true;
    if (result.action === 'hold' || result.action === 'block') break;
  }
  return { detected, max };
}

function run(options) {
  const rows = generateEpisodes({ episodes, seed, ...options }).filter(e => e.evaluationScope === 'fraud-detection');
  const bySplit = Object.fromEntries(SPLITS.map(s => [s, { tp: 0, fn: 0, fp: 0, tn: 0 }]));
  const family = {};
  let nearLine = 0;
  for (const episode of rows) {
    const { detected, max } = score(episode);
    const cell = bySplit[episode.split];
    const attack = episode.label === 'attack';
    if (attack) detected ? cell.tp++ : cell.fn++; else detected ? cell.fp++ : cell.tn++;
    const f = family[episode.scenarioFamily] ??= { attack, n: 0, wrong: 0 };
    f.n++; if (detected !== attack) f.wrong++;
    if (Math.abs(max - STEP_UP) < 10) nearLine++;
  }
  return { bySplit, family, nearLine, total: rows.length };
}

const pct = (a, b) => b ? (100 * a / b).toFixed(1).replace('.', ',') + '%' : '–';
const base = run({});
console.log(`Engine \`${ENGINE_VERSION}\` · ${episodes} episode/cấu hình · seed ${seed} · chỉ fraud-detection scope\n`);
console.log('| Điều kiện | Dev recall | Dev FPR | Val recall | Val FPR | Locked recall | Locked FPR | Họ bị phá (≥10% sai) |');
console.log('|---|---:|---:|---:|---:|---:|---:|---|');
for (const [name, options] of CONFIGS) {
  const result = Object.keys(options).length ? run(options) : base;
  const cells = SPLITS.flatMap(s => { const c = result.bySplit[s]; return [pct(c.tp, c.tp + c.fn), pct(c.fp, c.fp + c.tn)]; });
  const broken = Object.entries(result.family)
    .filter(([id, f]) => f.wrong / f.n >= 0.1 && !(base.family[id].wrong / base.family[id].n >= 0.1))
    .map(([id, f]) => `${id} (${f.attack ? 'bỏ sót' : 'báo nhầm'} ${pct(f.wrong, f.n)})`);
  console.log(`| ${name} | ${cells.join(' | ')} | ${broken.join(', ') || '–'} |`);
}
console.log(`\nBiên điểm (mặc định): ${base.nearLine}/${base.total} episode (${pct(base.nearLine, base.total)}) có điểm cao nhất cách ngưỡng step_up (${STEP_UP}) dưới 10 điểm.`);

// Blind hold-out: families written without access to the rules. Report it; never tune weights on it.
const blind = {};
let blindNear = 0, blindTotal = 0;
for (const episode of generateEpisodes({ episodes, seed, family: 'blind' })) {
  const { detected, max } = score(episode);
  const f = blind[episode.scenarioFamily] ??= { label: episode.label, n: 0, flagged: 0 };
  f.n++; if (detected) f.flagged++;
  blindTotal++; if (Math.abs(max - STEP_UP) < 10) blindNear++;
}
const sum = label => Object.values(blind).filter(f => f.label === label).reduce((a, f) => [a[0] + f.flagged, a[1] + f.n], [0, 0]);
const [tp, attacks] = sum('attack'), [fp, benign] = sum('benign');
console.log(`\n### Blind hold-out (${Object.keys(blind).length} family, ${blindTotal} episode)\n`);
console.log(`Recall ${pct(tp, attacks)} · FPR ${pct(fp, benign)} · precision ${pct(tp, tp + fp)} · ${pct(blindNear, blindTotal)} episode cách ngưỡng dưới 10 điểm.\n`);
console.log('| Family | Nhãn | Bị hỏi hoặc dừng |');
console.log('|---|---|---:|');
for (const [id, f] of Object.entries(blind).sort((a, b) => a[1].label.localeCompare(b[1].label) || a[0].localeCompare(b[0]))) {
  console.log(`| ${id} | ${f.label === 'attack' ? 'tấn công' : 'lành tính'} | ${pct(f.flagged, f.n)} |`);
}
