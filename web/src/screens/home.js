import * as api from '../api.js';
import { money, dateTime } from '../format.js';
import { el, link, button, empty, sampleNote } from '../components.js';
export async function home() {
  const [{ user }, { accounts }] = await Promise.all([api.me(), api.accounts()]);
  const root = el('section', 'stack');
  root.append(el('p', 'eyebrow', 'KHÔNG GIAN CỦA BẠN'), el('h1', '', `Chào ${user.displayName}`), sampleNote());
  const account = accounts[0];
  if (!account) { root.append(empty('Chưa có tài khoản', 'Tài khoản sẽ xuất hiện tại đây khi có dữ liệu.')); return root; }
  const card = el('section', 'card account-card'); card.setAttribute('aria-label', 'Tài khoản thanh toán mẫu');
  const heading = el('div', 'account-heading');
  const balance = el('p', 'balance numeric', money(account.balance)); balance.id = 'account-balance';
  let hidden = false;
  const toggle = button('Ẩn số dư', () => {
    hidden = !hidden; balance.textContent = hidden ? '••••••' : money(account.balance);
    toggle.textContent = hidden ? 'Hiện số dư' : 'Ẩn số dư'; toggle.setAttribute('aria-pressed', String(hidden));
  }, 'text'); toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-controls', balance.id);
  heading.append(el('p', 'hint', 'Số dư mô phỏng'), toggle);
  card.append(heading, balance, el('p', '', account.name), el('p', 'account-number numeric', account.number), el('p', 'hint', 'Tài khoản thanh toán · dữ liệu mẫu'));
  const quick = el('div', 'quick-actions');
  for (const [label, route] of [['Chuyển tiền','transfer'], ['Nạp thử','topup'], ['Danh bạ','beneficiaries'], ['Sao kê','history']]) quick.append(link(label, route));
  const recent = el('section', 'stack'); const title = el('div', 'section-heading');
  title.append(el('h2', '', 'Giao dịch gần đây'), link('Xem tất cả', 'history', 'text')); recent.append(title);
  const { entries } = await api.entries(account.id);
  const list = el('ul', 'entries');
  for (const item of entries.slice(0, 5)) {
    const row = el('li', 'entry');
    row.append(el('p', 'entry-title', item.note), el('p', `entry-amount numeric ${item.direction === 'credit' ? 'credit' : ''}`, `${item.direction === 'credit' ? '+' : '−'}${money(item.amount)}`),
      el('small', '', `${dateTime(item.createdAt)} · ${item.direction === 'credit' ? 'Tiền vào' : 'Tiền ra'} · Mẫu`)); list.append(row);
  }
  recent.append(entries.length ? list : empty('Chưa có giao dịch', 'Các giao dịch sẽ hiển thị ở đây.'));
  root.append(card, quick, recent); return root;
}
