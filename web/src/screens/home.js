import { icon } from '../icons.js';
import * as api from '../api.js';
import { money, dateTime } from '../format.js';
import { el, link, button, empty, toast, restriction } from '../components.js';
export async function home() {
  const { user, accounts } = await api.me();
  const root = el('section', 'stack');
  root.append(el('h1', '', `Chào ${user.displayName}`));
  const account = accounts[0];
  if(api.demoPin) root.append(el('p','notice',`PIN dùng thử: ${api.demoPin}. Hãy ghi nhớ PIN; mã chỉ hiện trong phiên trình duyệt này.`));
  if (!account) { root.append(empty('Chưa có tài khoản', 'Tài khoản sẽ xuất hiện tại đây khi có dữ liệu.')); return root; }
  const card = el('section', 'card account-card'); card.setAttribute('aria-label', 'Tài khoản thanh toán');
  const heading = el('div', 'account-heading');
  const balance = el('p', 'balance numeric', money(account.balance)); balance.id = 'account-balance';
  let hidden = false;
  const toggle = button('Ẩn số dư', () => {
    hidden = !hidden; balance.textContent = hidden ? '••••••' : money(account.balance);
    toggle.textContent = hidden ? 'Hiện số dư' : 'Ẩn số dư'; toggle.setAttribute('aria-pressed', String(hidden));
  }, 'text'); toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-controls', balance.id);
  heading.append(el('p', 'hint', 'Số dư mô phỏng'), toggle);
  const numberRow=el('div','account-heading');const copy=button('',async()=>{try{await navigator.clipboard.writeText(account.number);toast('Đã sao chép số tài khoản.');}catch{toast('Chưa sao chép được. Hãy chọn số tài khoản để sao chép.');}},'text');copy.setAttribute('aria-label','Sao chép số tài khoản');copy.append(icon('copy'));numberRow.append(el('p','account-number numeric',account.number),copy);card.append(el('p','hint','Tài khoản thanh toán'),el('h2','',account.name),numberRow,heading,balance);
  const quick = el('div', 'quick-actions');
  for (const [label, route] of [['Chuyển tiền','transfer'],['Quét QR','scan'],['Nhận tiền','receive'],['Nạp thử','topup'],['Hóa đơn','bills'],['Vay nhanh','loan'],['Smart OTP','otp'],['Sao kê','history'],['Danh bạ','beneficiaries'],['Khóa khẩn cấp','lock'],['Báo lừa đảo','report'],['Hạn mức','limits']]) {const item=link(label,route);item.prepend(icon(route));quick.append(item);}
  restriction(root,account,quick.querySelector('[href="#/transfer"]'));
  const recent = el('section', 'stack'); const title = el('div', 'section-heading');
  title.append(el('h2', '', 'Giao dịch gần đây'), link('Xem tất cả', 'history', 'text')); recent.append(title);
  const { entries } = await api.entries(account.id);
  const list = el('ul', 'entries');
  for (const item of entries.slice(0, 5)) {
    const row = el('li', 'entry');
    const direction=el('span','entry-icon');direction.append(icon(item.direction));row.append(direction,el('p', 'entry-title', item.counterparty.displayName), el('p', `entry-amount numeric ${item.direction === 'credit' ? 'credit' : ''}`, `${item.direction === 'credit' ? '+' : '−'}${money(item.amount)}`),
      el('small', '', `${dateTime(item.createdAt)} · ${item.direction === 'credit' ? 'Tiền vào' : 'Tiền ra'}`)); list.append(row);
  }
  recent.append(entries.length ? list : empty('Chưa có giao dịch', 'Chọn Nạp thử hoặc Chuyển tiền để tạo giao dịch đầu tiên.'));
  root.append(card, quick, recent); return root;
}
