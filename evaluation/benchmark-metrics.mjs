const isPositive = value => value === 'attack' || value === true;
const safeRate = (numerator, denominator) => denominator ? numerator / denominator : 0;

export function confusion(records, prediction = row => row.detected) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const row of records) {
    const actual = isPositive(row.label);
    const predicted = Boolean(prediction(row));
    if (actual && predicted) tp++;
    else if (!actual && predicted) fp++;
    else if (!actual && !predicted) tn++;
    else fn++;
  }
  return { tp, fp, tn, fn, total: tp + fp + tn + fn };
}

function rocAuc(records) {
  const rows = records.filter(row => Number.isFinite(row.score));
  const positives = rows.filter(row => isPositive(row.label)).length;
  const negatives = rows.length - positives;
  if (!positives || !negatives) return null;
  const sorted = [...rows].sort((a, b) => a.score - b.score);
  let rankSum = 0;
  for (let index = 0; index < sorted.length;) {
    let end = index + 1;
    while (end < sorted.length && sorted[end].score === sorted[index].score) end++;
    const averageRank = ((index + 1) + end) / 2;
    for (let tie = index; tie < end; tie++) if (isPositive(sorted[tie].label)) rankSum += averageRank;
    index = end;
  }
  return (rankSum - positives * (positives + 1) / 2) / (positives * negatives);
}

function prAuc(records) {
  const rows = records.filter(row => Number.isFinite(row.score));
  const positives = rows.filter(row => isPositive(row.label)).length;
  if (!positives) return null;
  rows.sort((a, b) => b.score - a.score);
  let tp = 0, fp = 0, previousRecall = 0, area = 0;
  for (let index = 0; index < rows.length;) {
    let end = index + 1;
    while (end < rows.length && rows[end].score === rows[index].score) end++;
    for (let cursor = index; cursor < end; cursor++) {
      if (isPositive(rows[cursor].label)) tp++;
      else fp++;
    }
    const recall = tp / positives;
    const precision = tp / (tp + fp);
    area += (recall - previousRecall) * precision;
    previousRecall = recall;
    index = end;
  }
  return area;
}

export function classificationMetrics(records) {
  const matrix = confusion(records);
  const { tp, fp, tn, fn, total } = matrix;
  const precision = safeRate(tp, tp + fp);
  const recall = safeRate(tp, tp + fn);
  const specificity = safeRate(tn, tn + fp);
  const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
  const denominator = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  return {
    count: total,
    positives: tp + fn,
    negatives: tn + fp,
    confusion: matrix,
    accuracy: safeRate(tp + tn, total),
    precision,
    recall,
    f1,
    specificity,
    balancedAccuracy: (recall + specificity) / 2,
    matthewsCorrelationCoefficient: denominator ? (tp * tn - fp * fn) / denominator : 0,
    falsePositiveRate: safeRate(fp, fp + tn),
    falseNegativeRate: safeRate(fn, fn + tp),
    rocAuc: rocAuc(records),
    prAuc: prAuc(records)
  };
}

export function prevalencePrecision(metrics, prevalence) {
  const tpr = metrics.recall;
  const fpr = metrics.falsePositiveRate;
  const numerator = tpr * prevalence;
  const denominator = numerator + fpr * (1 - prevalence);
  return denominator ? numerator / denominator : 0;
}

export function percentile(values, percent) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(percent * sorted.length) - 1));
  return sorted[index];
}

export function summarizeRows(records) {
  const grouped = new Map();
  for (const row of records) {
    const key = row.scenarioFamily;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  return Object.fromEntries([...grouped].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, rows]) => [key, classificationMetrics(rows)]));
}
