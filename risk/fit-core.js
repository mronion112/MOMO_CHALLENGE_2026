// Pure, deterministic fitting utilities. No filesystem or platform dependencies.
export const FEATURE_NAMES = Object.freeze([
  'reviewVisibleMs', 'editReturns', 'hiddenCount', 'hiddenMs'
]);
export const QUANTA = Object.freeze([1000, 1, 1, 1000]);

export function vector(features) {
  if (!features || typeof features !== 'object') return null;
  const values = FEATURE_NAMES.map(name => features[name]);
  if (values.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) return null;
  if (!Number.isInteger(values[1]) || !Number.isInteger(values[2])) return null;
  return values;
}

export function quantile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  return sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower);
}

export function neighbors(values, artifact) {
  return artifact.references.map((reference, index) => {
    const contributions = values.map((value, j) => ((value - reference[j]) / artifact.scale[j]) ** 2);
    return { index, contributions, distance: Math.sqrt(contributions.reduce((a, b) => a + b, 0)) };
  }).sort((a, b) => a.distance - b.distance || a.index - b.index).slice(0, artifact.k);
}

export function distance(values, artifact) {
  const selected = neighbors(values, artifact);
  return selected.reduce((sum, item) => sum + item.distance, 0) / selected.length;
}

export function fitReference(rows, source, k = 3) {
  if (!Array.isArray(rows) || rows.length < 5) throw new Error('At least five reference rows required');
  if (!Number.isInteger(k) || k < 1 || k >= rows.length) throw new Error('Invalid k');
  if (typeof source !== 'string' || !/^[a-z0-9-]+$/.test(source)) throw new Error('Invalid source label');
  const references = rows.map(row => {
    const values = vector(row);
    if (!values) throw new Error('Incomplete or invalid reference row');
    return values.map((value, j) => Math.round(value / QUANTA[j]) * QUANTA[j]);
  });
  const center = FEATURE_NAMES.map((_, j) => quantile(references.map(row => row[j]), 0.5));
  const scale = FEATURE_NAMES.map((_, j) => {
    const column = references.map(row => row[j]);
    return Math.max(quantile(column, 0.75) - quantile(column, 0.25), QUANTA[j]);
  });
  const artifact = {
    schemaVersion: 1,
    modelVersion: `${source}:knn-iqr-v1`,
    source,
    featureNames: [...FEATURE_NAMES],
    center,
    scale,
    k,
    references,
    threshold: 0,
    thresholdMethod: 'illustrative-reference-loo-q95-times-1.25-floor-0.5',
    sampleCount: references.length,
    participantCount: 0
  };
  const calibration = references.map((row, i) => distance(row, {
    ...artifact, references: references.filter((_, j) => i !== j)
  }));
  artifact.threshold = Math.max(0.5, quantile(calibration, 0.95) * 1.25);
  if (!Number.isFinite(artifact.threshold)) throw new Error('Non-finite fitted threshold');
  return artifact;
}
