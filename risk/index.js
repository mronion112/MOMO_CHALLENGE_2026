import artifact from './model.js';
import { vector, neighbors } from './fit-core.js';

export const POLICY_VERSION = 'illustrative-policy-v2';

/**
 * Pure, synchronous browser/Worker-safe scorer; no I/O or mutable state.
 * Only baseline and combined are public policies.
 * Raw distance d uses IQR-scaled k-nearest neighbors. Public score is
 * d / (1 + d), an illustrative distance index, never a probability.
 * Missing/invalid behavior falls back to context; baseline ignores features.
 */
export function assess(context, features, policy = 'combined') {
  if (!context || typeof context.newPayee !== 'boolean' ||
      !['low', 'medium', 'high'].includes(context.amountBand)) {
    throw new TypeError('Invalid context');
  }
  if (!['baseline', 'combined'].includes(policy)) {
    throw new TypeError('Unknown policy');
  }

  const contextVerify = context.newPayee && context.amountBand === 'high';
  const contextReason = contextVerify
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

  const selected = neighbors(values, artifact);
  const rawDistance = selected.reduce((sum, item) => sum + item.distance, 0) / selected.length;
  const exceedsThreshold = rawDistance > artifact.threshold;
  const behaviorVerify = context.newPayee && context.amountBand === 'medium' && exceedsThreshold;
  const verify = contextVerify || behaviorVerify;
  const score = rawDistance / (1 + rawDistance);
  const reasons = [
    behaviorVerify
      ? 'Người nhận mới, số tiền thuộc dải trung bình và hành vi vượt ngưỡng minh họa: cần xác minh.'
      : contextReason,
    exceedsThreshold
      ? 'Hành vi vượt ngưỡng của bộ tham chiếu tự tạo; không kết luận có gian lận.'
      : 'Hành vi trong ngưỡng của bộ tham chiếu tự tạo; không chứng minh giao dịch an toàn.',
    `Đã xem màn hình xác nhận ${values[0]} ms, quay lại sửa ${values[1]} lần.`,
    `Ứng dụng bị ẩn ${values[2]} lần, tổng cộng ${values[3]} ms.`
  ];
  return result(verify ? 'verify' : 'continue', 'sufficient', reasons, score);
}
