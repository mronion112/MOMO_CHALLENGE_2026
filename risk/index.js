import artifact from './model.js';
import { vector, distance, neighbors } from './fit-core.js';

export const POLICY_VERSION = 'illustrative-policy-v4';
export const PHASE_POLICY_VERSION = `${POLICY_VERSION}:phase-v1`;
export const PHASE_CONTRACT_VERSION = 'phase-observation-v1';

const PHASE_LIMITS = Object.freeze({
  amountVisibleMs: 86400000,
  amountPauseCount: 17280,
  reviewVisibleMs: 86400000,
  reviewPauseCount: 17280
});

function validPhase(phase) {
  return phase && typeof phase === 'object' && !Array.isArray(phase) &&
    Reflect.ownKeys(phase).length === 4 &&
    Object.entries(PHASE_LIMITS).every(([key, maximum]) =>
      Object.hasOwn(phase, key) && Number.isSafeInteger(phase[key]) &&
      phase[key] >= 0 && phase[key] <= maximum);
}

function assessPhase(context, features) {
  const incumbent = assess(context, features, 'combined');
  // Historical records are replayed unchanged; never infer phase from aggregates.
  if (!features || typeof features !== 'object' || !Object.hasOwn(features, 'phase')) {
    return incumbent;
  }
  const phase = features.phase;
  if (!validPhase(phase)) {
    throw new TypeError('Invalid features.phase');
  }
  // A flagged payee is a context decision; pause observations never override it.
  if (context.payeeFlagged === true) return { ...incumbent, policyVersion: PHASE_POLICY_VERSION };
  if (incumbent.coverage !== 'sufficient') {
    return {
      ...incumbent,
      policyVersion: PHASE_POLICY_VERSION,
      reasons: [
        'Có dữ liệu pha nhưng thiếu hoặc không hợp lệ dữ liệu hành vi tổng hợp; dùng chính sách ngữ cảnh.',
        ...incumbent.reasons
      ]
    };
  }

  const rawDistance = distance(vector(features), artifact);
  const exceedsThreshold = rawDistance > artifact.threshold;
  const eligible = context.newPayee && context.amountBand === 'medium';
  const amountReady = phase.amountPauseCount >= 2;
  const reviewReady = phase.reviewPauseCount >= 1;
  const candidate = eligible && exceedsThreshold && amountReady && reviewReady;
  const action = eligible ? (candidate ? 'verify' : 'continue') : incumbent.action;
  return {
    ...incumbent,
    action,
    policyVersion: PHASE_POLICY_VERSION,
    reasons: [
      !eligible
        ? 'Ngoài nhóm người nhận mới có số tiền thuộc dải trung bình; giữ quyết định hiện hành theo ngữ cảnh.'
        : candidate
          ? 'Người nhận mới, số tiền thuộc dải trung bình; khoảng cách kNN vượt ngưỡng hiện hành, có ít nhất 2 khoảng nghỉ ở pha số tiền và 1 ở pha xác nhận: phương án quan sát đề xuất xác minh.'
          : 'Người nhận mới, số tiền thuộc dải trung bình; chưa đồng thời đủ điều kiện kNN và số khoảng nghỉ theo pha: phương án quan sát đề xuất tiếp tục.',
      `kNN tổng hợp: k=${artifact.k}, khoảng cách trung bình=${rawDistance}, ngưỡng=${artifact.threshold}; điều kiện vượt ngưỡng nghiêm ngặt: ${exceedsThreshold ? 'đạt' : 'chưa đạt'}.`,
      `Pha số tiền: hiển thị ${phase.amountVisibleMs} ms, ${phase.amountPauseCount} khoảng nghỉ; điều kiện ít nhất 2: ${amountReady ? 'đạt' : 'chưa đạt'}.`,
      `Pha xác nhận: hiển thị ${phase.reviewVisibleMs} ms, ${phase.reviewPauseCount} khoảng nghỉ; điều kiện ít nhất 1: ${reviewReady ? 'đạt' : 'chưa đạt'}.`,
      'Thời gian hiển thị dài đơn độc không tạo đề xuất xác minh theo pha. Bộ tham chiếu tự tạo không chứng minh an toàn hay gian lận và không suy luận cảm xúc.',
      `Hợp đồng ${PHASE_CONTRACT_VERSION}; chỉ quan sát, quyết định mặc định vẫn dùng combined.`
    ]
  };
}

/**
 * Analyst-only explanation of the k-NN distance: the k nearest stored references and the
 * two measurements that contribute most to it. Never changes a decision. Null without
 * valid behavior. foregroundDistance is the distance the combined policy also requires
 * above threshold when the wallet was hidden (both away measurements set to 0).
 */
export function explain(features) {
  const values = vector(features);
  if (!values || !values.every(Number.isSafeInteger)) return null;
  const nearest = neighbors(values, artifact);
  const mean = j => nearest.reduce((sum, item) => sum + artifact.references[item.index][j], 0) / nearest.length;
  const deviations = artifact.featureNames.map((feature, j) => ({
    feature, value: values[j], nearestMean: mean(j),
    contribution: nearest.reduce((sum, item) => sum + item.contributions[j], 0)
  })).filter(item => item.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution).slice(0, 2)
    .map(({ contribution, ...item }) => item);
  return {
    distance: distance(values, artifact),
    foregroundDistance: values[2] > 0 || values[3] > 0 ? distance([values[0], values[1], 0, 0], artifact) : null,
    threshold: artifact.threshold,
    nearest: nearest.map(item => Object.fromEntries(
      artifact.featureNames.map((name, j) => [name, artifact.references[item.index][j]]))),
    deviations
  };
}

export function compareAssessments(context, features) {
  return {
    baseline: assess(context, features, 'baseline'),
    combined: assess(context, features, 'combined'),
    phase: assess(context, features, 'phase')
  };
}

/**
 * Pure, synchronous browser/Worker-safe scorer; no I/O or mutable state.
 * Only baseline and combined are public policies; phase is internal observation.
 * Raw distance d uses IQR-scaled k-nearest neighbors. Public score is
 * d / (1 + d), an illustrative distance index, never a probability.
 * Missing/invalid behavior falls back to context; baseline ignores features.
 */
export function assess(context, features, policy = 'combined') {
  if (!context || typeof context.newPayee !== 'boolean' ||
      !['low', 'medium', 'high'].includes(context.amountBand) ||
      !['undefined', 'boolean'].includes(typeof context.payeeFlagged)) {
    throw new TypeError('Invalid context');
  }
  if (!['baseline', 'combined', 'phase'].includes(policy)) {
    throw new TypeError('Unknown policy');
  }
  if (policy === 'phase') return assessPhase(context, features);

  // v4: a payee on the (simulated) warning list always asks, with or without behavior data.
  // Without payeeFlagged the decision is identical to v3.1, which keeps APK 0.2.0 parity.
  const contextVerify = context.payeeFlagged === true || (context.newPayee && context.amountBand === 'high');
  const contextReason = context.payeeFlagged === true
    ? 'Tài khoản nhận nằm trong danh sách cảnh báo mô phỏng: cần xác minh theo ngữ cảnh.'
    : contextVerify
    ? 'Người nhận mới, số tiền thuộc dải cao: cần xác minh theo ngữ cảnh.'
    : !context.newPayee
      ? 'Người nhận không mới: ngữ cảnh không yêu cầu xác minh.'
      : context.amountBand === 'low'
        ? 'Người nhận mới, số tiền thuộc dải thấp: ngữ cảnh không yêu cầu xác minh.'
        : 'Người nhận mới, số tiền thuộc dải trung bình: riêng ngữ cảnh chưa yêu cầu xác minh.';

  const result = (action, coverage, reasons, score = null) => ({
    action,
    coverage,
    reasons,
    modelVersion: artifact.modelVersion,
    policyVersion: `${POLICY_VERSION}:${policy}`,
    score
  });

  if (policy === 'baseline') {
    return result(contextVerify ? 'verify' : 'continue', 'insufficient', [
      'Phương án cơ sở chỉ dùng ngữ cảnh.',
      contextReason
    ]);
  }

  const values = vector(features);
  // The frozen contract requires safe nonnegative integers for all four fields.
  // A null field, missing field or invalid value makes behavior unavailable.
  if (!values || !values.every(Number.isSafeInteger)) {
    return result(contextVerify ? 'verify' : 'continue', 'insufficient', [
      'Thiếu hoặc không hợp lệ dữ liệu hành vi; dùng chính sách ngữ cảnh.',
      contextReason
    ]);
  }

  const rawDistance = distance(values, artifact);
  const exceedsThreshold = rawDistance > artifact.threshold;
  const interrupted = values[2] > 0 || values[3] > 0;
  const eligible = context.newPayee && context.amountBand === 'medium' && exceedsThreshold;
  const foregroundEvidence = eligible && interrupted && distance([values[0], values[1], 0, 0], artifact) > artifact.threshold;
  const behaviorVerify = eligible && (!interrupted || foregroundEvidence);
  const verify = contextVerify || behaviorVerify;
  const score = rawDistance / (1 + rawDistance);
  const reasons = [
    behaviorVerify && context.payeeFlagged !== true
      ? 'Người nhận mới, số tiền thuộc dải trung bình và hành vi vượt ngưỡng minh họa: cần xác minh.'
      : contextReason,
    exceedsThreshold
      ? 'Hành vi vượt ngưỡng của bộ tham chiếu tự tạo; không kết luận có gian lận.'
      : 'Hành vi trong ngưỡng của bộ tham chiếu tự tạo; không chứng minh giao dịch an toàn.',
    `Đã xem màn hình xác nhận ${values[0]} ms, quay lại sửa ${values[1]} lần.`,
    `Ứng dụng bị ẩn ${values[2]} lần, tổng cộng ${values[3]} ms.`
  ];
  if (eligible && interrupted) {
    reasons.push(foregroundEvidence ? 'Các thao tác trong ví vẫn vượt ngưỡng khi bỏ hai số đo rời ví.'
      : 'Việc rời ví đơn lẻ chưa đủ căn cứ để yêu cầu xác minh.');
  }
  return result(verify ? 'verify' : 'continue', 'sufficient', reasons, score);
}
