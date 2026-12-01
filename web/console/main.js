import { el, button, field, toast } from '../src/components.js';
import { money, dateTime } from '../src/format.js';
import { icon } from '../src/icons.js';
import { createApi, errorText } from './api.js';
import { actions, statuses, reviews, answers, choices, metrics, measurement, eventText } from './presentation.js';

const main = document.getElementById('main'), navigation = document.getElementById('navigation');
const api = createApi(undefined, () => { user = null; showAuth(); });
let user = null, generation = 0, refresh = null;
const number = value => value == null ? 'Chưa có' : Number(value).toLocaleString('vi-VN');
const section = title => { const node = el('section', 'panel stack'); node.append(el('h2', '', title)); return node; };
function textLink(text, href) { const node = el('a', '', text); node.href = href; return node; }
function selectField(root, id, title, values) {
  const wrap = el('div', 'field'), label = el('label', '', title), input = el('select');
  label.htmlFor = input.id = id;
  for (const [value, text] of Object.entries(values)) { const option = el('option', '', text); option.value = value; input.append(option); }
  wrap.append(label, input); root.append(wrap); return input;
}
function inputField(root, name, label, options = {}) {
  const f = field({ name, label, ...options }); root.append(f.node); return f.input;
}
function feedback() { const node = el('p', 'feedback'); node.setAttribute('role', 'status'); return node; }
function action(root, label, task, message = feedback()) {
  const control = button(label, async () => {
    control.disabled = true; message.textContent = '';
    try { await task(); } catch (error) { message.textContent = errorText(error); }
    finally { control.disabled = false; }
  }, 'secondary'); root.append(control); if (!message.parentNode) root.append(message); return control;
}
function submit(form, label, task) {
  const control = button(label, null); control.type = 'submit'; const message = feedback(); form.append(control, message);
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (control.disabled || !form.reportValidity()) return;
    control.disabled = true; message.textContent = '';
    try { await task(message); } catch (error) { message.textContent = errorText(error); }
    finally { control.disabled = false; }
  }); return message;
}
function bar(value, max, label, kind = 'verify') {
  const node = el('progress', `risk-${kind}`); node.max = Math.max(1, max); node.value = value;
  node.setAttribute('aria-label', label); return node;
}
function badge(risk) { const node = el('span', `badge risk-${risk.action}`); node.append(icon(risk.action), document.createTextNode(`${risk.score ?? 'Chưa có'} điểm · ${actions[risk.action] || risk.action}`)); return node; }
function pair(root, label, value) { const row = el('div', 'data-row'); row.append(el('span', 'muted', label), el('strong', '', value)); root.append(row); }
function updated(node) { node.textContent = `Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN', { hour12: false })}`; }
function reset() { generation++; refresh = null; main.replaceChildren(); navigation.replaceChildren(); navigation.hidden = true; }

function showAuth(register = false) {
  reset(); const form = el('form', 'panel auth stack');
  form.append(el('h1', '', register ? 'Đăng ký chuyên viên' : 'Đăng nhập giám sát'));
  const username = inputField(form, 'username', 'Tên đăng nhập', { autocomplete: 'username' });
  const password = inputField(form, 'password', 'Mật khẩu', { type: 'password', autocomplete: register ? 'new-password' : 'current-password' });
  let displayName, pin, inviteCode;
  if (register) {
    displayName = inputField(form, 'display-name', 'Tên hiển thị', { autocomplete: 'name' });
    pin = inputField(form, 'pin', 'PIN 6 số', { type: 'password', pin: true, autocomplete: 'new-password' });
    inviteCode = inputField(form, 'invite-code', 'Mã mời', { type: 'password' });
  }
  submit(form, register ? 'Tạo tài khoản chuyên viên' : 'Đăng nhập', async () => {
    if (register) await api.register({ username: username.value.trim(), password: password.value, displayName: displayName.value.trim(), pin: pin.value, inviteCode: inviteCode.value });
    else await api.login({ username: username.value.trim(), password: password.value });
    password.value = ''; if (pin) pin.value = ''; if (inviteCode) inviteCode.value = '';
    await loadSession();
  });
  const link = textLink(register ? 'Về đăng nhập' : 'Đăng ký chuyên viên', register ? '#/login' : '#/register');
  link.addEventListener('click', event => { event.preventDefault(); showAuth(!register); });
  form.append(link, textLink('Về ứng dụng khách hàng', '/bank.html')); main.append(form);
}
async function signOut() { await api.logout(); user = null; showAuth(); }
function denied() {
  reset(); const panel = section('Tài khoản này không có quyền giám sát');
  panel.append(textLink('Về ứng dụng khách hàng', '/bank.html')); action(panel, 'Đăng xuất', signOut); main.append(panel);
}
async function loadSession() {
  try { user = await api.me(); if ((user.role ?? user.user?.role) !== 'analyst') denied(); else route(); }
  catch (error) {
    if (error.status === 401) { user = null; showAuth(); return; }
    reset(); const box = section('Chưa kiểm tra được phiên'); box.append(el('p', '', errorText(error))); action(box, 'Thử lại', loadSession); main.append(box);
  }
}
function route() {
  if (!user) { showAuth(location.hash === '#/register'); return; }
  if ((user.role ?? user.user?.role) !== 'analyst') { denied(); return; }
  reset(); navigation.hidden = false;
  const name = location.hash.slice(2).split('?')[0], current = ['overview', 'queue', 'watchlist'].includes(name) ? name : 'overview';
  for (const [key, title] of [['overview', 'Tổng quan'], ['queue', 'Hàng chờ'], ['watchlist', 'Danh sách cảnh báo']]) {
    const link = textLink(title, `#/${key}`); if (key === current) link.setAttribute('aria-current', 'page'); navigation.append(link);
  }
  action(navigation, 'Đăng xuất', signOut);
  const heading = el('div', 'page-heading'), stamp = el('p', 'hint', 'Chưa cập nhật');
  heading.append(el('h1', '', { overview: 'Tổng quan giám sát', queue: 'Hàng chờ toàn hệ thống', watchlist: 'Danh sách cảnh báo' }[current]), stamp);
  main.append(heading);
  ({ overview, queue, watchlist })[current](stamp, generation);
}

function overview(stamp, version) {
  const layout = el('div', 'overview-layout'), summary = section('Lệnh chuyển trong 24 giờ'), events = section('Luồng sự kiện');
  const summaryBody = el('div', 'stack'), eventsBody = el('ol', 'event-list'), error = feedback();
  summary.append(summaryBody); events.append(eventsBody); layout.append(summary, events); main.append(error, layout);
  let busy = false;
  refresh = async () => {
    if (busy) return; busy = true;
    const results = await Promise.allSettled([api.summary(), api.events()]);
    busy = false; if (version !== generation) return;
    const errors = results.filter(r => r.status === 'rejected'); error.textContent = errors.map(r => errorText(r.reason)).join(' ');
    const y = window.scrollY, eventScroll = eventsBody.scrollTop;
    if (results[0].status === 'fulfilled') {
      const s = results[0].value, nodes = el('div', 'stack');
      nodes.append(el('p', 'headline-number', `${number(s.transfers.total)} lệnh`));
      for (const [key, title] of Object.entries(actions)) {
        const count = s.transfers.byAction[key] ?? 0, row = el('div', 'distribution');
        pair(row, title, `${number(count)} · ${s.transfers.total ? (count / s.transfers.total * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : 0}%`);
        row.append(bar(count, s.transfers.total, `${title}: ${count} lệnh`, key)); nodes.append(row);
      }
      const stats = el('div', 'stats');
      for (const [label, value] of [['Cảnh báo / 1.000 lệnh', number(s.alertsPer1000)], ['Tiền đang bị dừng', money(s.heldAmount)], ['Tài khoản bị hạn chế', number(s.restrictedAccounts)], ['Tài khoản đóng băng', number(s.frozenAccounts)], ['Đăng nhập sai', number(s.failedLogins)]]) {
        const tile = el('div', 'stat'); tile.append(el('span', 'muted', label), el('strong', '', value)); stats.append(tile);
      }
      nodes.append(stats, el('h3', '', 'Mười luật xuất hiện nhiều nhất'));
      const rules = el('ol', 'rule-list');
      for (const r of [...s.topRules].sort((a, b) => b.count - a.count).slice(0, 10)) { const li = el('li'); pair(li, r.code, `${number(r.count)} lần`); rules.append(li); }
      if (!rules.children.length) rules.append(el('li', 'muted', 'Chưa có luật phát cảnh báo.'));
      nodes.append(rules); summaryBody.replaceChildren(nodes);
    }
    if (results[1].status === 'fulfilled') {
      const rows = [...results[1].value.events].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
      eventsBody.replaceChildren(...rows.map(e => {
        const li = el('li'); li.append(el('p', '', e.summary), el('p', 'hint', `${e.userDisplayName || 'Hệ thống'} · ${dateTime(e.at)}`));
        if (e.transferId) li.append(textLink('Xem ca', `#/queue?id=${encodeURIComponent(e.transferId)}`)); return li;
      }));
      if (!rows.length) eventsBody.append(el('li', 'muted', 'Chưa có sự kiện.'));
    }
    if (!errors.length) updated(stamp);
    eventsBody.scrollTop = eventScroll; window.scrollTo({ top: y });
  };
  action(main, 'Tải lại', () => refresh?.()); refresh();
}

function queue(stamp, version) {
  const layout = el('div', 'queue-layout'), left = section('Danh sách ca'), detail = section('Chi tiết ca');
  const filters = el('form', 'filters');
  const actionFilter = selectField(filters, 'action-filter', 'Hành động', { '': 'Mọi hành động', ...actions });
  const statusFilter = selectField(filters, 'status-filter', 'Trạng thái', { '': 'Mọi trạng thái', ...statuses });
  const search = inputField(filters, 'search', 'Tên người gửi hoặc nhận', { type: 'search' }); search.required = false; search.maxLength = 100;
  const list = el('div', 'case-list'), error = feedback(), count = el('p', 'hint');
  left.append(filters, error, count, list); detail.append(el('p', 'muted', 'Chọn một ca để xem lý do, số đo và xử lý.'));
  layout.append(left, detail); main.append(layout);
  let rows = [], pages = 1, cursor = null, selected = null, filterVersion = 0, busy = false, detailVersion = 0;
  let applied = { action: '', status: '', q: '' };
  const more = action(left, 'Tải thêm', async () => { if (busy || !cursor) return; await reload(true); }, error); more.hidden = true;
  function renderRows() {
    const scroll = list.scrollTop, y = window.scrollY, existing = new Map([...list.children].map(n => [n.dataset.id, n]));
    rows.sort((a, b) => (b.risk.score ?? -1) - (a.risk.score ?? -1) || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
    const nodes = rows.map(c => {
      let node = existing.get(c.id);
      if (!node) { node = button('', () => open(c.id), 'secondary'); node.classList.add('case-row'); node.dataset.id = c.id; }
      node.setAttribute('aria-pressed', String(c.id === selected));
      node.replaceChildren(badge(c.risk), el('strong', '', `${c.from.displayName} → ${c.to.displayName}`), el('span', '', `${money(c.amount)} · ${statuses[c.status] || c.status}`), el('span', 'hint', dateTime(c.createdAt)));
      return node;
    });
    // Keep existing buttons (and keyboard focus) when their identity remains in the page.
    const keep = new Set(nodes); for (const node of [...list.children]) if (!keep.has(node)) node.remove();
    nodes.forEach((node, index) => { if (list.children[index] !== node) list.insertBefore(node, list.children[index] || null); });
    if (!nodes.length) list.append(el('p', 'muted', 'Không có ca phù hợp.'));
    count.textContent = `Đang hiển thị ${rows.length} ca · điểm cao trước`; more.hidden = !cursor;
    list.scrollTop = scroll; window.scrollTo({ top: y });
  }
  async function reload(add = false) {
    if (busy) return; busy = true; more.disabled = true;
    const ticket = filterVersion, target = add ? 1 : pages;
    try {
      let next = add ? cursor : undefined, fetched = [];
      for (let i = 0; i < target; i++) {
        const result = await api.cases({ ...applied, cursor: next });
        fetched.push(...result.cases); next = result.nextCursor ?? result.cursor ?? null;
        if (!next) break;
      }
      if (version !== generation || ticket !== filterVersion) return;
      rows = [...new Map((add ? [...rows, ...fetched] : fetched).map(c => [c.id, c])).values()];
      if (add) pages++; cursor = next; error.textContent = ''; renderRows(); updated(stamp);
    } catch (e) { if (version === generation && ticket === filterVersion) error.textContent = errorText(e); }
    finally { busy = false; more.disabled = false; if (version === generation && ticket !== filterVersion) reload(); }
  }
  function applyFilters() { applied = { action: actionFilter.value, status: statusFilter.value, q: search.value.trim() }; filterVersion++; pages = 1; cursor = null; more.hidden = true; reload(); }
  submit(filters, 'Áp dụng bộ lọc', async () => applyFilters());
  actionFilter.addEventListener('change', applyFilters); statusFilter.addEventListener('change', applyFilters);
  refresh = () => reload(); action(left, 'Tải lại hàng chờ', () => reload(), error); reload();
  async function open(id) {
    selected = id; renderRows(); const ticket = ++detailVersion;
    detail.replaceChildren(el('h2', '', 'Đang tải ca…'));
    try {
      const c = await api.case(id);
      if (version !== generation || ticket !== detailVersion) return;
      renderCase(detail, c, api, () => open(id), () => reload());
    } catch (e) {
      if (version !== generation || ticket !== detailVersion) return;
      detail.replaceChildren(el('h2', '', 'Chưa tải được ca'), el('p', '', errorText(e))); action(detail, 'Thử lại', () => open(id));
    }
  }
  const initial = new URLSearchParams(location.hash.split('?')[1] || '').get('id'); if (initial) open(initial);
}

function renderCase(root, c, api, reopen, reload) {
  root.replaceChildren(el('h2', '', `Ca ${c.id}`), el('p', '', `${c.from.displayName} → ${c.to.displayName}`), el('p', 'headline-number', money(c.amount)), badge(c.risk));
  root.append(el('p', 'hint', `${statuses[c.status] || c.status} · ${dateTime(c.createdAt)}`), el('p', 'hint', 'Mốc điểm: 30 thêm bước · 60 hỏi thêm · 90 dừng · 120 tạm khóa. Điểm không giới hạn ở 100.'));
  const reasons = section('Lý do theo điểm');
  for (const r of [...c.risk.reasons].sort((a, b) => b.points - a.points)) {
    const row = el('div', 'reason'); row.append(el('strong', '', `${r.code} · +${r.points}`), bar(r.points, Math.max(c.risk.score || 0, ...c.risk.reasons.map(x => x.points)), `${r.code}: ${r.points} điểm`, c.risk.action), el('p', '', r.text)); reasons.append(row);
  }
  if (!c.risk.reasons.length) reasons.append(el('p', 'muted', 'Không có lý do cộng điểm.'));
  const measurements = section('Số đo thao tác');
  for (const [title, keys, data] of [
    ['Bước xem lại', ['reviewVisibleMs', 'editReturns', 'hiddenCount', 'hiddenMs'], c.features],
    ['Theo giai đoạn', ['amountVisibleMs', 'amountPauseCount', 'reviewVisibleMs', 'reviewPauseCount'], c.features?.phase],
    ['Đo nền', ['payeeEntryMs', 'payeePauseCount', 'payeePasted', 'amountEntryMs'], c.features?.passive]
  ]) { measurements.append(el('h3', '', title)); for (const key of keys) pair(measurements, metrics[key], measurement(key, data?.[key])); }
  root.append(reasons, measurements, el('p', 'notice', `Người gửi trả lời: ${answers[c.senderAnswer] || 'Chưa trả lời'}${c.finalChoice ? ' · Chọn ' + (choices[c.finalChoice] || c.finalChoice) : ''}`));
  const timeline = section('Dòng thời gian'), events = el('ol', 'timeline');
  for (const e of [...c.timeline].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
    const li = el('li'); li.append(el('p', '', eventText(e)), el('p', 'hint', dateTime(e.createdAt))); events.append(li);
  }
  if (!events.children.length) events.append(el('li', 'muted', 'Chưa có sự kiện.')); timeline.append(events); root.append(timeline);
  const policies = section('So ba chính sách'); root.append(policies);
  async function compare() {
    const comparison = await api.compare(c.id); if (!policies.isConnected) return;
    const body = el('div', 'policy-grid');
    for (const [key, title] of [['baseline', 'Ngữ cảnh'], ['combined', 'Kết hợp'], ['phase', 'Theo giai đoạn']]) {
      const p = comparison[key], box = el('div', 'policy'); box.append(el('h3', '', title), el('p', '', `${actions[p.action]} · ${p.score ?? 'Không có điểm'}`), el('p', 'hint', p.coverage === 'sufficient' ? 'Đủ số đo' : 'Thiếu số đo'), el('p', '', p.reasons.join(' ')), el('p', 'hint', `${p.modelVersion} · ${p.policyVersion}`)); body.append(box);
    }
    policies.replaceChildren(el('h2', '', 'So ba chính sách'), el('p', 'hint', 'Điểm chính sách từ 0 đến 1, tách khỏi điểm rủi ro.'), body);
    if (comparison.explain) {
      const x = comparison.explain;
      policies.append(el('p', '', `Khoảng cách ${x.distance}; chỉ thời gian hiện ${x.foregroundDistance ?? 'không có'}; ngưỡng ${x.threshold}. Khoảng cách lớn hơn ngưỡng biểu thị lệch bộ tham chiếu mẫu.`));
      for (const d of x.deviations) policies.append(el('p', '', `${metrics[d.feature] || d.feature}: ${measurement(d.feature, d.value)}; trung bình lân cận ${measurement(d.feature, d.nearestMean)}.`));
      policies.append(el('p', 'hint', `${x.nearest.length} điểm lân cận trong bộ tham chiếu mẫu.`));
    } else policies.append(el('p', 'muted', 'Thiếu số đo để giải thích khoảng cách.'));
  }
  compare().catch(e => { if (!policies.isConnected) return; policies.append(el('p', '', e.status === 409 ? 'Ca chưa có đánh giá để so sánh.' : errorText(e))); action(policies, 'Thử so sánh lại', compare); });
  const reviewForm = el('form', 'panel stack'); reviewForm.append(el('h2', '', 'Đánh giá chuyên viên'));
  const review = selectField(reviewForm, 'review', 'Nhãn đánh giá', { '': 'Chọn nhãn', ...reviews }); review.required = true; review.value = c.review || '';
  const note = inputField(reviewForm, 'review-note', 'Ghi chú (tối đa 1.000 ký tự)'); note.required = false; note.maxLength = 1000; note.value = c.reviewNote || '';
  submit(reviewForm, 'Lưu đánh giá', async message => {
    if (!confirm(`Lưu nhãn “${reviews[review.value]}” cho ca ${c.id}?\n${note.value}`)) return;
    await api.review(c.id, { review: review.value, note: note.value }); message.textContent = 'Đã lưu đánh giá.'; toast('Đã lưu đánh giá.'); await reopen();
  }); root.append(reviewForm);
  const controls = section('Hành động trên tài khoản');
  const reason = inputField(controls, 'account-reason', 'Lý do đóng băng hoặc thêm cảnh báo'); reason.maxLength = 1000;
  const result = feedback(); controls.append(result);
  const reasonValue = () => { if (!reason.value.trim()) throw Error('Hãy nhập lý do trước khi thực hiện.'); return reason.value.trim(); };
  for (const [side, title] of [['from', 'Tài khoản gửi'], ['to', 'Tài khoản nhận']]) {
    const account = c[side], id = account.accountId || c[`${side}AccountId`], box = el('div', 'account-actions');
    box.append(el('h3', '', title), el('p', '', `${account.displayName} · ${account.number}`), el('p', 'hint', account.status === 'frozen' ? 'Đang đóng băng' : account.status === 'active' ? 'Đang hoạt động' : 'Chưa có trạng thái tài khoản'));
    for (const [label, method] of [['Đóng băng', 'freeze'], ['Mở đóng băng', 'unfreeze'], ...(side === 'from' ? [['Gỡ hạn chế', 'unrestrict']] : [])]) {
      const b = action(box, label, async () => {
        const why = method === 'freeze' ? reasonValue() : undefined;
        if (!confirm(`${label} ${title.toLocaleLowerCase('vi-VN')} ${account.displayName} (${account.number})?${why ? '\nLý do: ' + why : ''}`)) return;
        const response = await api[method](id, why);
        result.textContent = `${label} thành công: ${response.status === 'frozen' ? 'tài khoản đã đóng băng' : response.status === 'active' ? 'tài khoản đã hoạt động' : 'đã gỡ hạn chế'}.`;
        toast(result.textContent); await reload(); await reopen();
      }, result); b.disabled = !id;
    }
    controls.append(box);
  }
  const payeeNumber = inputField(controls, 'payee-number', 'Số tài khoản nhận đầy đủ để thêm cảnh báo'); payeeNumber.inputMode = 'numeric'; payeeNumber.pattern = '[0-9]+';
  if (/^\d+$/.test(c.to.number)) payeeNumber.value = c.to.number;
  else controls.append(el('p', 'hint', 'Số tài khoản trong ca đang được che. Nhập số đầy đủ đã xác minh trước khi thêm cảnh báo.'));
  controls.append(el('p', 'hint', `${c.to.flagged ? 'Người nhận có cảnh báo' : 'Người nhận chưa có cờ cảnh báo'} · ${number(c.to.reports ?? 0)} báo cáo`));
  action(controls, 'Thêm người nhận vào danh sách cảnh báo', async () => {
    const why = reasonValue(); if (!payeeNumber.reportValidity()) return;
    const fullNumber = payeeNumber.value.trim(), suffix = c.to.number.replace(/\D/g, '');
    if (suffix && !fullNumber.endsWith(suffix)) throw Error('Số nhập không khớp các số cuối của người nhận trong ca.');
    if (!confirm(`Thêm tài khoản ${fullNumber} vào danh sách cảnh báo?\nLý do: ${why}`)) return;
    await api.addWatch(fullNumber, why); result.textContent = 'Đã thêm tài khoản nhận vào danh sách cảnh báo.'; toast(result.textContent);
  }, result); root.append(controls);
  action(root, 'Tải lại chi tiết ca', async () => { if (confirm('Tải lại chi tiết ca? Ghi chú chưa lưu sẽ được thay bằng dữ liệu đã lưu.')) await reopen(); });
}

function watchlist(stamp, version) {
  const layout = el('div', 'watchlist-layout'), list = section('Các tài khoản đang có cảnh báo'), form = el('form', 'panel stack');
  form.append(el('h2', '', 'Thêm cảnh báo'));
  const account = inputField(form, 'watch-number', 'Số tài khoản'); account.inputMode = 'numeric'; account.pattern = '[0-9]+';
  const reason = inputField(form, 'watch-reason', 'Lý do'); reason.maxLength = 1000;
  const table = el('table'), caption = el('caption', 'hint', 'Chỉ gỡ được mục do chuyên viên thêm.'), head = el('thead'), tr = el('tr'), body = el('tbody'), error = feedback();
  for (const title of ['Tài khoản', 'Lý do', 'Nguồn', 'Báo cáo', 'Thao tác']) { const th = el('th', '', title); th.scope = 'col'; tr.append(th); }
  head.append(tr); table.append(caption, head, body); list.append(error, table); layout.append(list, form); main.append(layout);
  async function load() {
    const result = await api.watchlist(); if (version !== generation) return;
    body.replaceChildren();
    for (const e of result.entries) {
      const row = el('tr'), who = el('td'); who.append(el('strong', '', e.displayName), el('div', 'hint', e.number));
      const controls = el('td'); row.append(who, el('td', '', e.reason), el('td', '', ({ analyst: 'Chuyên viên', 'sandbox-fixture': 'Mẫu sandbox', reports: 'Người dùng báo cáo' })[e.source] || e.source), el('td', '', number(e.reports)), controls);
      if (e.source === 'analyst') action(controls, 'Gỡ', async () => {
        if (!confirm(`Gỡ cảnh báo tài khoản ${e.number} (${e.displayName})?`)) return;
        await api.removeWatch(e.accountId); toast('Đã gỡ cảnh báo.'); await load();
      }, error); else controls.append(el('span', 'hint', 'Không thể gỡ tại đây'));
      body.append(row);
    }
    if (!result.entries.length) { const row = el('tr'), cell = el('td', 'muted', 'Chưa có tài khoản trong danh sách cảnh báo.'); cell.colSpan = 5; row.append(cell); body.append(row); }
    error.textContent = ''; updated(stamp);
  }
  submit(form, 'Thêm cảnh báo', async message => {
    if (!reason.value.trim()) throw Error('Hãy nhập lý do.');
    if (!confirm(`Thêm cảnh báo cho tài khoản ${account.value.trim()}?\nLý do: ${reason.value.trim()}`)) return;
    await api.addWatch(account.value.trim(), reason.value.trim()); message.textContent = 'Đã thêm cảnh báo.'; toast(message.textContent); await load();
  }); action(list, 'Tải lại', load, error); load().catch(e => { if (version === generation) error.textContent = errorText(e); });
}

window.addEventListener('hashchange', route);
// Five-second refresh only while visible; each screen guards overlap and stale responses.
setInterval(() => { if (!document.hidden && refresh) refresh(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && refresh) refresh(); });
main.append(el('p', '', 'Đang kiểm tra phiên…')); loadSession();
