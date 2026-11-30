import * as api from '../api.js';
import { el, link, button, sampleNote, toast } from '../components.js';
import { navigate } from '../router.js';
export function welcome() {
  const root = el('section', 'welcome stack');
  const art = el('div', 'welcome-art', 'n'); art.setAttribute('aria-hidden', 'true');
  const actions = el('div', 'actions');
  const trial = button('Dùng thử ngay', async () => {
    trial.disabled = true; trial.textContent = 'Đang mở bản mẫu…';
    try { await api.guest(); if (root.isConnected) { navigate('home'); toast('Đang xem tài khoản mẫu Minh An.'); } }
    catch { toast('Chưa mở được bản mẫu. Hãy thử lại.'); }
    finally { trial.disabled = false; trial.textContent = 'Dùng thử ngay'; }
  });
  actions.append(trial, link('Đăng nhập', 'login'), link('Tạo tài khoản', 'register', 'text'));
  root.append(el('p', 'eyebrow', 'CHỦ ĐỘNG TRONG TỪNG NHỊP'), el('h1', '', 'Một nhịp an tâm, mỗi lần chuyển.'),
    el('p', 'muted', 'Khám phá tài khoản và giao dịch trong không gian tiền mô phỏng của Nhịp An.'), art,
    actions, sampleNote(), el('p', 'hint', 'Không dùng mật khẩu bạn đang dùng ở nơi khác. Chỉ dùng tên hư cấu; không cần email hay số điện thoại.'));
  return root;
}
