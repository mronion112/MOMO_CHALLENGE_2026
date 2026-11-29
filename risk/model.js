import { fitReference } from './fit-core.js';

// ILLUSTRATIVE REFERENCE ARTIFACT: hand-authored technical fixtures, not user research.
// All rows are intended as near-normal references, including keyboard-only and
// interrupted review patterns. They do not establish population normality.
export const referenceRows = Object.freeze([
  [12000, 0, 0, 0], [18000, 0, 0, 0], [24000, 1, 0, 0],
  [30000, 1, 0, 0], [36000, 2, 0, 0], [45000, 1, 0, 0],
  [60000, 2, 0, 0], [22000, 0, 1, 8000], [35000, 1, 1, 15000],
  [50000, 2, 1, 30000], [70000, 1, 2, 60000], [90000, 3, 2, 90000]
].map(([reviewVisibleMs, editReturns, hiddenCount, hiddenMs]) => Object.freeze({
  reviewVisibleMs, editReturns, hiddenCount, hiddenMs
})));

// Parameters and threshold are actually computed, deterministically, from the
// labeled fixtures above. Offline fit can materialize this as a literal module.
const artifact = fitReference(referenceRows, 'illustrative-synthetic-v1');
Object.freeze(artifact.featureNames);
Object.freeze(artifact.center);
Object.freeze(artifact.scale);
artifact.references.forEach(Object.freeze);
Object.freeze(artifact.references);
export default Object.freeze(artifact);
