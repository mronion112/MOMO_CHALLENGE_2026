import * as api from '../api.js';
import { el, field, button, link, sampleNote, toast } from '../components.js';
import { navigate } from '../router.js';
export function authForm(registering) {
  const root = el('section', 'stack');
  root.append(link('← Quay lại', 'welcome', 'text'), el('h1', '', registering ? 'Tạo tài khoản' : 'Đăng nhập'), sampleNote(),
    el('p', '', 'Không dùng mật khẩu bạn đang dùng ở nơi khác.'));
  const form = el('form', 'stack'); form.noValidate = true;
  const fields = {
    username: field({ name: 'username', label: 'Tên đăng nhập', autocomplete: 'username', hint: '3–20 ký tự: a–z, 0–9 hoặc dấu gạch dưới.' }),
    ...(registering ? { displayName: field({ name: 'displayName', label: 'Tên hiển thị', hint: 'Tên hư cấu, 2–40 ký tự chữ và dấu cách.' }) } : {}),
    password: field({ name: 'password', label: 'Mật khẩu', type: 'password', autocomplete: registering ? 'new-password' : 'current-password', hint: registering ? 'Ít nhất 10 ký tự, khác tên đăng nhập.' : 'Bản mẫu không kiểm tra mật khẩu tài khoản thật.' }),
    ...(registering ? { pin: field({ name: 'pin', label: 'PIN 6 số', type: 'password', pin: true, autocomplete: 'new-password', hint: 'Nhập đúng 6 chữ số. Không dùng PIN thật.' }) } : {})
  };
  for (const item of Object.values(fields)) form.append(item.node);
  const feedback = el('p', 'field-error'); feedback.setAttribute('role', 'alert');
  const submit = button(registering ? 'Xem thử đăng ký' : 'Xem thử đăng nhập'); submit.type = 'submit';
  form.append(feedback, submit, link(registering ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Tạo tài khoản', registering ? 'login' : 'register', 'text'));
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (submit.disabled) return;
    const values = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, key === 'password' || key === 'pin' ? value.input.value : value.input.value.trim()]));
    const errors = {};
    if (!/^[a-z0-9_]{3,20}$/.test(values.username)) errors.username = 'Nhập 3–20 ký tự a–z, 0–9 hoặc dấu gạch dưới.';
    if (!values.password) errors.password = 'Nhập mật khẩu để thử biểu mẫu.';
    if (registering) {
      if (!/^[\p{L}\p{M} ]{2,40}$/u.test(values.displayName)) errors.displayName = 'Nhập tên gồm 2–40 ký tự chữ và dấu cách.';
      if (values.password.length < 10 || values.password.toLowerCase() === values.username.toLowerCase()) errors.password = 'Mật khẩu cần ít nhất 10 ký tự và khác tên đăng nhập.';
      if (!/^[0-9]{6}$/.test(values.pin)) errors.pin = 'PIN cần đúng 6 chữ số.';
    }
    for (const [name, value] of Object.entries(fields)) value.setError(errors[name] || '');
    if (Object.keys(errors).length) { fields[Object.keys(errors)[0]].input.focus(); return; }
    submit.disabled = true; form.setAttribute('aria-busy', 'true'); feedback.textContent = '';
    try {
      await (registering ? api.register(values) : api.login(values));
      form.reset();
      if (root.isConnected) { navigate('home'); toast('Đang xem tài khoản mẫu; chưa xác thực hay lưu tài khoản.'); }
    } catch (error) {
      feedback.textContent = error.status === 423
        ? `Tạm khóa. Thử lại sau ${Math.max(1, Math.ceil((error.retryAfter || 900) / 60))} phút.`
        : error.message || 'Chưa xử lý được. Vui lòng thử lại.';
    } finally { submit.disabled = false; form.removeAttribute('aria-busy'); }
  });
  root.append(form); return root;
}
