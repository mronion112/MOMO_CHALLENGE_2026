import { assess } from '../../risk/index.js';
import { shape, member, reject } from './http.js';
const DAY = 86400000;
const FEATURE_LIMITS = { reviewVisibleMs: DAY, editReturns: 10000, hiddenCount: 10000, hiddenMs: DAY };
const FEATURE_KEYS = Object.keys(FEATURE_LIMITS);
const PHASE_LIMITS = Object.freeze({ amountVisibleMs: DAY, amountPauseCount: 17280, reviewVisibleMs: DAY, reviewPauseCount: 17280 });

function featuresInput(value) {
  if (value === null) return null;
  const hasPhase = value !== undefined && typeof value === 'object' &&
    Object.prototype.hasOwnProperty.call(value, 'phase');
  shape(value, hasPhase ? [...FEATURE_KEYS, 'phase'] : FEATURE_KEYS);
  const normalized = {};
  for (const name of FEATURE_KEYS) {
    const number = value[name];
    if (number !== null && (!Number.isSafeInteger(number) || number < 0)) {
      reject(400, 'Chỉ số hành vi phải là số nguyên an toàn không âm hoặc null.');
    }
    normalized[name] = number === null ? null : Math.min(number, FEATURE_LIMITS[name]);
  }
  if (hasPhase) {
    shape(value.phase, Object.keys(PHASE_LIMITS));
    normalized.phase = {};
    for (const [name, maximum] of Object.entries(PHASE_LIMITS)) {
      const number = value.phase[name];
      if (!Number.isSafeInteger(number) || number < 0 || number > maximum) {
        reject(400, 'Chỉ số pha phải là số nguyên trong giới hạn cho phép.');
      }
      normalized.phase[name] = number;
    }
  }
  return normalized;
}
function validateAssessment(result, features, policy = 'combined') {
    shape(result, ['action', 'coverage', 'reasons', 'modelVersion', 'policyVersion', 'score']);
    member(result.action, ['continue', 'verify']);
    member(result.coverage, ['sufficient', 'insufficient']);
    if (!Array.isArray(result.reasons) || result.reasons.length < 1 || result.reasons.length > 16 ||
        !result.reasons.every(v => typeof v === 'string' && v.trim().length > 0 && v.length <= 1000) ||
        !['modelVersion', 'policyVersion'].every(k => typeof result[k] === 'string' &&
          result[k].trim().length > 0 && result[k].length <= 128) ||
        !(result.score === null || (typeof result.score === 'number' && Number.isFinite(result.score) &&
          result.score >= 0 && result.score <= 1)) ||
        (result.coverage === 'sufficient' && (policy === 'baseline' || features === null ||
          !FEATURE_KEYS.some(k => Object.prototype.hasOwnProperty.call(features, k) &&
            Number.isSafeInteger(features[k]) && features[k] >= 0)))) {
      throw new Error('Invalid assessment');
    }
}
function evaluate(context, features, policy = 'combined') {
  try {
    const result = assess(structuredClone(context), structuredClone(features), policy);
    validateAssessment(result,features,policy);
    return { assessment: JSON.parse(JSON.stringify(result)), failed: false };
  } catch {
    return { failed: true, assessment: {
      action: 'verify', coverage: 'insufficient', score: null,
      modelVersion: 'unavailable', policyVersion: 'fallback-v1',
      reasons: ['Tạm giữ vì dịch vụ đánh giá chưa khả dụng.'],
    } };
  }
}
export { featuresInput, evaluate, validateAssessment };
