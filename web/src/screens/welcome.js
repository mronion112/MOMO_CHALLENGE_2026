import * as api from '../api.js';
import { el, link, button, toast } from '../components.js';
import { navigate } from '../router.js';
export function welcome() {
  const root = el('section', 'welcome stack');
  // The hero is the thing itself: a specimen of the account card the visitor is about to get.
  const art = el('div', 'card account-card welcome-card'); art.setAttribute('aria-hidden', 'true');
  art.append(el('p', 'hint', 'Tài khoản thanh toán'), el('p', 'account-number numeric', '9900 •••• 2026'), el('p', 'balance numeric', '20.000.000 ₫'));
  const actions = el('div', 'actions');
  const trial = button('Dùng thử ngay', async () => {
    trial.disabled = true; trial.textContent = 'Đang mở tài khoản…';
    try { await api.guest(); if (root.isConnected) { navigate('home'); toast('Đã mở tài khoản dùng thử.'); } }
    catch (error) { toast(api.errorMessage(error)); }
    finally { trial.disabled = false; trial.textContent = 'Dùng thử ngay'; }
  });
  actions.append(trial, link('Đăng nhập', 'login'), link('Tạo tài khoản', 'register', 'text'));
  root.append(el('h1', '', 'Chuyển tiền có thêm một nhịp kiểm tra.'),
    el('p', 'muted', 'TechIn Bank là ngân hàng số mô phỏng. Tài khoản, chuyển tiền và sao kê đều chạy thật; tiền thì không.'), art,
    actions, el('p', 'hint', 'Không dùng mật khẩu bạn đang dùng ở nơi khác. Chỉ dùng tên hư cấu; không cần email hay số điện thoại.'));
  root.append(el('p','hint','TechIn Bank đo thời gian và nhịp thao tác trong ứng dụng để phát hiện giao dịch bất thường. Không ghi phím bấm, không đọc ứng dụng khác.'));
  return root;
}
