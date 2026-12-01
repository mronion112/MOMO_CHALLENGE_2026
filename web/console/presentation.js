export const actions = { continue: 'Chuyển ngay', step_up: 'Thêm bước xác nhận', verify: 'Hỏi thêm', hold: 'Dừng kiểm tra', block: 'Tạm khóa chuyển tiền' };
export const statuses = { draft: 'Bản nháp', verify: 'Chờ trả lời', completed: 'Hoàn tất', held: 'Đã dừng', cancelled: 'Đã hủy' };
export const reviews = { checked: 'Đã kiểm tra', follow_up: 'Cần theo dõi', false_alarm: 'Báo nhầm' };
export const answers = { yes: 'Có', unsure: 'Chưa chắc', no: 'Không' };
export const choices = { hold: 'dừng lại', verified: 'tiếp tục sau khi tự xác minh', cancel: 'hủy lệnh' };
export const metrics = {
  reviewVisibleMs: 'Thời gian xem lại', editReturns: 'Số lần quay lại sửa', hiddenCount: 'Số lần ẩn trang', hiddenMs: 'Thời gian ẩn trang',
  amountVisibleMs: 'Thời gian ở bước số tiền', amountPauseCount: 'Số quãng dừng ở bước số tiền', reviewPauseCount: 'Số quãng dừng khi xem lại',
  payeeEntryMs: 'Thời gian nhập người nhận', payeePauseCount: 'Số quãng dừng khi nhập người nhận', payeePasted: 'Dán số tài khoản', amountEntryMs: 'Thời gian nhập số tiền'
};
export function measurement(key, value) {
  if (value == null) return 'Không đo';
  if (key === 'payeePasted') return value ? 'Có' : 'Không';
  return key.endsWith('Ms') ? `${(value / 1000).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} giây` : `${value.toLocaleString('vi-VN')} lần`;
}
export function eventText(event) {
  const d = event.detail || {};
  if (event.summary) return event.summary;
  switch (event.kind) {
    case 'risk_decision': return `Bộ máy rủi ro chọn ${actions[d.action] || 'hành động chưa biết'} · ${d.score ?? 'Chưa có'} điểm${d.codes?.length ? ' · ' + d.codes.join(', ') : ''}`;
    case 'transfer.responded': return `Người gửi chọn ${choices[d.choice] || 'chưa xác định'}, trả lời: ${answers[d.answer] || 'Chưa trả lời'}`;
    case 'transfer.assessed': return `Đã đánh giá lệnh: ${statuses[d.status] || 'chưa có trạng thái'}`;
    case 'case.reviewed': return `Chuyên viên ghi nhãn: ${reviews[d.review] || 'chưa có nhãn'}${d.note ? ' · ' + d.note : ''}`;
    default: return ({ 'pin_failed': 'Nhập sai PIN', 'transfer.created': 'Người gửi tạo lệnh chuyển tiền', 'transfer.completed': 'Lệnh chuyển tiền hoàn tất', 'transfer.cancelled': 'Người gửi hủy lệnh', 'transfer.held': 'Lệnh được dừng để kiểm tra', 'transfer.otp_requested': 'Người gửi yêu cầu mã OTP', 'console.account.freeze': 'Chuyên viên đóng băng tài khoản', 'console.account.unfreeze': 'Chuyên viên mở đóng băng tài khoản', 'console.account.unrestrict': 'Chuyên viên gỡ hạn chế tài khoản', 'console.watchlist.add': 'Chuyên viên thêm tài khoản vào danh sách cảnh báo', 'console.watchlist.remove': 'Chuyên viên gỡ tài khoản khỏi danh sách cảnh báo' })[event.kind] || `Đã ghi nhận sự kiện (${event.kind})`;
  }
}
