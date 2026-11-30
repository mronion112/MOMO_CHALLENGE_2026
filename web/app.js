(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const missing = 'Chưa có dữ liệu';
  const money = n => Number.isSafeInteger(n) && n >= 0 ? new Intl.NumberFormat('vi-VN').format(n) + ' ₫' : missing;
  const statusNames = { draft: 'Bản nháp', verify: 'Cần xác minh', held: 'Đã dừng để kiểm tra', cancelled: 'Đã hủy', completed: 'Đã hoàn tất' };
  const recipientNames = { friend: 'Người thân', tuition: 'Học phí', new: 'Người nhận mới' };
  const finalStates = new Set(['held', 'cancelled', 'completed']);
  const storageKey = 'nhip-an-recovery-v1';
  const state = { workspace: null, balance: null, transfer: null, snapshot: null, recipient: 'new', pending: null, busy: false, uncertain: false, cases: [], selected: null, screen: 'entry', analyst: false, editing: false, restore: null, answeredNo: false };
  let storageOK = true;
  let pollTimer;
  let requestGeneration = 0;
  let detailGeneration = 0;
  let metrics = null;
  let lastTick = 0;
  let metricTimer;
  let amountStarted = false;
  let activeRequests = 0;
  let away = !document.hasFocus();
  let pageAway = false;
  let auxiliary = null;
  let measuredMode = null;
  let phaseAnchor = null;
  let legacyMode = null;
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
  const sec = ms => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Math.round(ms / 100) / 10)} giây`;
  const times = count => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(count)} lần`;
  const measures = { reviewVisibleMs: ['thời gian xem lại', sec], editReturns: ['quay lại sửa', times], hiddenCount: ['số lần trang bị ẩn', times], hiddenMs: ['thời gian trang bị ẩn', sec] };
  const choiceNames = { hold: 'Dừng lại để kiểm tra', verified: 'Tự xác nhận đã kiểm tra rồi chuyển', cancel: 'Hủy giao dịch' };
  const put = (id, value) => { $(id).textContent = value == null || value === '' ? missing : String(value); };
  const show = (id, visible) => { $(id).hidden = !visible; };
  const announce = message => put('app-announcement', message);
  const focus = id => $(id).focus();
  const canRespond = () => state.transfer && ['draft', 'verify'].includes(state.transfer.status);
  function save() {
    const p = state.pending;
    const value = { workspace: state.workspace, transferId: state.transfer?.id || null, pending: p ? { key: p.key, path: p.path, kind: p.kind, choice: p.body?.choice || p.choice || null } : null };
    try { sessionStorage.setItem(storageKey, JSON.stringify(value)); }
    catch { storageOK = false; }
  }
  try { state.restore = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch { storageOK = false; }
  function error(message, network = false) {
    put(network ? 'network-error-message' : 'form-error', message);
    show(network ? 'network-alert' : 'form-error', true);
    announce(message);
  }
  function clearError() { show('form-error', false); }
  async function request(path, method = 'GET', body, key) {
    tick(); activeRequests++; tick();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const headers = { Accept: 'application/json' };
      if (method !== 'GET') { headers['Content-Type'] = 'application/json'; headers['Idempotency-Key'] = key || uuid(); }
      const response = await fetch(path, { method, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      let data;
      try { data = await response.json(); } catch { throw new Error('Phản hồi hệ thống không hợp lệ. Hãy kiểm tra trạng thái.'); }
      if (!response.ok) {
        const failure = new Error(typeof data.error === 'string' ? data.error : 'Hệ thống chưa xử lý được yêu cầu.');
        failure.status = response.status;
        throw failure;
      }
      return data;
    } catch (e) {
      if (!e.status && (e.name === 'AbortError' || e instanceof TypeError)) throw new Error('Kết nối bị gián đoạn. Chưa biết yêu cầu đã được xử lý hay chưa; hãy kiểm tra trạng thái trước khi tiếp tục.');
      throw e;
    } finally { clearTimeout(timer); tick(); activeRequests--; tick(); }
  }
  function controls() {
    const locked = state.busy || state.uncertain || !!state.pending;
    $('analyst-workspace-button').disabled = state.busy;
    $('customer-workspace-button').disabled = state.busy;
    for (const button of $('cases-body').querySelectorAll('[data-action="open-case"]')) button.disabled = state.busy;
    $('review-button').disabled = !state.workspace || locked || !!state.transfer;
    $('confirm-transfer').disabled = locked || !!auxiliary || !state.transfer || !['draft', 'verify'].includes(state.transfer.status) || state.transfer.status === 'verify' && !$('verified-officially').checked;
    $('invoice-open').disabled = locked;
    $('official-channel').disabled = locked;
    $('verified-officially').disabled = locked;
    for (const button of document.querySelectorAll('.answer')) button.disabled = locked || state.transfer?.status !== 'verify';
    $('review-consent-off').disabled = !$('telemetry-consent').checked;
    $('verify-transfer').disabled = locked || !canRespond();
    $('review-stop').disabled = locked || !canRespond();
    $('stop-transfer').disabled = locked || !canRespond();
    $('edit-recipient').disabled = locked || !canRespond();
    $('new-transfer').disabled = locked || !!state.transfer && !finalStates.has(state.transfer.status);
    $('resume-transfer').disabled = locked || state.transfer?.status !== 'verify';
    $('retry-sync').disabled = state.busy;
    $('refresh-cases').disabled = state.busy || !state.workspace;
    $('compare-policies').disabled = state.busy || !state.selected || !state.selected.assessment || state.uncertain;
    $('record-false-positive').disabled = state.busy || !state.selected || state.uncertain;
    for (const el of $('transfer-form').querySelectorAll('input:not(#telemetry-consent), .recipient-choice, [data-amount]')) el.disabled = locked || !!state.transfer;
  }
  function balance(value) {
    state.balance = Number.isSafeInteger(value) && value >= 0 ? value : null;
    put('trial-balance', money(state.balance));
    put('result-balance', money(state.balance));
  }
  async function session() {
    const data = await request('/v1/session', 'POST', {}, sessionKey);
    if (typeof data.workspaceId !== 'string' || !Number.isSafeInteger(data.balance) || data.balance < 0) throw new Error('Thông tin phiên thử không hợp lệ.');
    const oldWorkspace = state.workspace || state.restore?.workspace;
    state.workspace = data.workspaceId;
    if (oldWorkspace && oldWorkspace !== data.workspaceId) {
      state.transfer = null; state.pending = null; state.restore = null; state.snapshot = null; state.uncertain = false;
      resetMetrics(); setScreen('entry');
      announce('Phiên cũ đã hết hạn. Đã mở không gian thử mới; không truy cập dữ liệu phiên cũ.');
    }
    balance(data.balance);
    put('customer-session-id', data.workspaceId);
    put('session-readiness', 'Đã kết nối. Bạn đang sử dụng tiền mô phỏng.');
    return data;
  }
  const sessionKey = uuid();
  function measurementAllowed() {
    return !!metrics && $('telemetry-consent').checked && !state.busy && !state.pending && !state.uncertain && !activeRequests && !state.analyst && !auxiliary && !pageAway && navigator.onLine && !document.activeElement?.closest('.consent-box');
  }
  function currentPhase() {
    if (!measurementAllowed() || away || !document.hasFocus() || document.visibilityState !== 'visible') return null;
    if (state.screen === 'review') return 'review';
    return state.screen === 'entry' && amountStarted ? 'amount' : null;
  }
  function tick() {
    const now = performance.now();
    if (metrics) {
      const delta = Math.max(0, now - lastTick);
      if (legacyMode) metrics[legacyMode] += delta;
      if (measuredMode) metrics.phase[`${measuredMode}VisibleMs`] += delta;
    }
    lastTick = now;
    const next = currentPhase();
    if (next !== measuredMode) { measuredMode = next; phaseAnchor = next ? now : null; }
    // Hidden totals remain legacy diagnostics, never comparable phase time.
    legacyMode = metrics && state.screen === 'review' && !state.analyst && !auxiliary
      ? document.visibilityState === 'hidden' ? 'hiddenMs' : 'reviewVisibleMs'
      : null;
  }
  function meaningful() {
    tick();
    if (!measuredMode) return;
    const now = performance.now();
    const gap = phaseAnchor === null ? null : now - phaseAnchor;
    if (gap !== null && gap >= 5000 && gap <= 60000) metrics.phase[`${measuredMode}PauseCount`]++;
    phaseAnchor = now;
  }
  function openAuxiliary(kind) {
    if (state.busy || state.pending || state.uncertain) return;
    tick(); auxiliary = kind; tick();
    show('review-panel', false); show('lookup-panel', true);
    show('invoice-content', kind === 'invoice'); show('official-content', kind === 'official');
    put('lookup-heading', kind === 'invoice' ? 'Tra hóa đơn mẫu' : 'Gọi qua kênh chính thức');
    focus('lookup-heading');
  }
  function closeAuxiliary() {
    tick(); auxiliary = null;
    show('lookup-panel', false); renderTransfer(true); tick();
  }
  function paintMetrics() {
    tick();
    put('signal-visible-time', metrics ? sec(metrics.reviewVisibleMs) : 'Không đo');
    put('signal-hidden-time', metrics ? sec(metrics.hiddenMs) : 'Không đo');
    put('signal-hidden-count', metrics ? times(metrics.hiddenCount) : 'Không đo');
    put('signal-edit-returns', metrics ? times(metrics.editReturns) : 'Không đo');
    for (const phase of ['amount', 'review']) {
      put(`signal-${phase}-phase`, metrics ? `${sec(metrics.phase[`${phase}VisibleMs`])} · ${metrics.phase[`${phase}PauseCount`]} lần dừng` : 'Không đo');
    }
  }
  function resetMetrics() {
    metrics = $('telemetry-consent').checked ? { reviewVisibleMs: 0, editReturns: 0, hiddenCount: 0, hiddenMs: 0, phase: { amountVisibleMs: 0, amountPauseCount: 0, reviewVisibleMs: 0, reviewPauseCount: 0 } } : null;
    amountStarted = false; measuredMode = null; phaseAnchor = null; legacyMode = null;
    lastTick = performance.now(); tick(); paintMetrics();
  }
  function visibility() {
    tick();
    if (metrics && state.screen === 'review' && !state.analyst && !auxiliary && document.visibilityState === 'hidden') metrics.hiddenCount++;
    paintMetrics();
  }
  function consentChanged() {
    tick(); clearInterval(metricTimer); document.removeEventListener('visibilitychange', visibility);
    resetMetrics();
    if (metrics) {
      document.addEventListener('visibilitychange', visibility);
      metricTimer = setInterval(paintMetrics, 500);
    } else if (state.pending?.kind === 'confirm') {
      // A sent request cannot be recalled. Never replay its telemetry after revocation.
      state.pending.body = undefined;
      state.pending.noReplay = true;
      save();
    }
    put('consent-state', metrics ? 'Đang đo thao tác' : 'Đang tắt đo');
    controls();
  }
  function features() {
    tick();
    if (!metrics) return null;
    const result = Object.fromEntries(['reviewVisibleMs', 'editReturns', 'hiddenCount', 'hiddenMs'].map(key => [key, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(metrics[key]))]));
    const phase = Object.fromEntries(Object.entries(metrics.phase).map(([key, value]) => [key, Math.floor(value)]));
    // Never clip phase data to fit the contract. Omit an exhausted observation.
    if (Object.entries(phase).every(([key, value]) => Number.isSafeInteger(value) && value >= 0 && value <= (key.endsWith('Ms') ? 86400000 : 17280))) result.phase = phase;
    return result;
  }
  function setScreen(screen, moveFocus = false) {
    if (state.screen !== screen) meaningful();
    tick(); state.screen = screen;
    if (screen !== 'review') { auxiliary = null; show('lookup-panel', false); }
    tick();
    show('consent-box', screen === 'entry');
    show('transfer-entry', screen === 'entry'); show('review-panel', screen === 'review' && !auxiliary); show('transfer-result', screen === 'result');
    for (const [id, name] of [['step-recipient', 'entry'], ['step-review', 'review'], ['step-result', 'result']]) {
      if (name === screen) $(id).setAttribute('aria-current', 'step'); else $(id).removeAttribute('aria-current');
    }
    controls();
    if (moveFocus && !state.analyst) focus(screen === 'entry' ? 'recipient-account' : screen === 'review' ? 'review-heading' : 'result-heading');
  }
  function switchWorkspace(analyst) {
    tick(); state.analyst = analyst; tick();
    show('customer-workspace', !analyst); show('analyst-workspace', analyst);
    $('customer-workspace-button').setAttribute('aria-pressed', String(!analyst));
    $('analyst-workspace-button').setAttribute('aria-pressed', String(analyst));
    focus(analyst ? 'analyst-heading' : 'customer-heading');
    if (analyst && state.workspace) run(loadCases);
  }
  // Người gửi đọc một câu vì sao bị hỏi; lý do đầy đủ của hệ thống nằm trong phần thu gọn và ở bàn chuyên viên.
  function assessment(a, context) {
    const asked = a?.action === 'verify';
    put('decision-label', asked ? 'Ví hỏi thêm một bước' : 'Chưa xác nhận');
    put('decision-title', asked ? 'Vì sao ví hỏi thêm?' : 'Kiểm tra lại trước khi xác nhận');
    put('decision-reason', !asked ? 'Khi bạn xác nhận, ví kiểm tra giao dịch. Nếu không cần hỏi thêm, tiền thử được chuyển ngay.'
      : (context?.amountBand === 'high' ? 'Bạn đang chuyển một khoản lớn cho người nhận mới.'
        : context ? 'Bạn đang chuyển cho người nhận mới và đã sửa hoặc dừng lại lâu hơn thường lệ ở bước này.'
        : 'Ví cần hỏi thêm một câu trước khi chuyển.') + ' Tiền chưa rời ví. Việc hỏi thêm không có nghĩa người nhận là người lừa đảo.');
    $('review-evidence').replaceChildren();
    for (const reason of a?.reasons || []) { const li = document.createElement('li'); li.textContent = reason; $('review-evidence').append(li); }
    show('review-evidence-details', !!a);
    put('policy-continuation-note', a ? a.coverage === 'sufficient' ? 'Ví đã dùng số đo thao tác bạn đồng ý chia sẻ.' : 'Ví không dùng số đo thao tác cho giao dịch này.' : 'Tên, ngân hàng, số tài khoản và lời nhắn chỉ nằm trên thiết bị này để bạn đối chiếu; ví thử không gửi chúng đi.');
    put('build-version', a ? `Mô hình ${a.modelVersion} · Chính sách ${a.policyVersion}` : 'Bản thử nghiệm · Phiên bản chưa tải');
  }
  function renderTransfer(moveFocus = false) {
    const t = state.transfer;
    if (!t) { setScreen('entry', moveFocus); return; }
    const c = state.cases.find(item => item.id === t.id);
    const s = state.snapshot;
    put('review-amount', money(s?.amount ?? c?.amount));
    put('review-recipient', s?.name || recipientNames[c?.recipient] || missing);
    put('review-account', s ? `${s.bank} · ${s.account}` : 'Không lưu thông tin tài khoản trên thiết bị');
    put('review-note', s?.note || 'Không có lời nhắn được lưu');
    put('review-transaction-id', t.id);
    assessment(t.assessment || null, t.context);
    const asked = t.status === 'verify';
    put('confirm-transfer', asked ? 'Tiếp tục chuyển tiền thử' : 'Xác nhận chuyển tiền thử');
    // Nút chính là hành động an toàn nhất ở từng trạng thái: xác nhận khi chưa bị hỏi, dừng lại khi đã bị hỏi.
    $('confirm-transfer').className = 'button ' + (asked ? 'button-secondary' : 'button-primary');
    $('verify-transfer').className = 'button ' + (asked ? 'button-primary' : 'button-secondary');
    $('verify-transfer').parentNode.prepend(asked ? $('verify-transfer') : $('confirm-transfer'));
    show('confirm-transfer', !asked || state.answeredNo); show('verified-label', asked && state.answeredNo);
    show('verification-question', asked);
    show('official-channel', t.status === 'verify');
    put('transfer-status', statusNames[t.status] || missing);
    $('transfer-status').dataset.status = t.status;
    put('result-heading', statusNames[t.status] || missing);
    const descriptions = { held: 'Giao dịch đã dừng, tiền chưa rời ví. Hãy tự gọi ngân hàng hoặc người nhận qua số bạn đã biết từ trước; đừng gọi số do người đang hối thúc đưa. Khi đã chắc chắn, hãy tạo giao dịch mới.', cancelled: 'Hệ thống đã xác nhận hủy giao dịch; không ghi nợ.', completed: 'Hệ thống đã hoàn tất chuyển tiền mô phỏng.', verify: 'Chưa ghi nợ. Hãy tự kiểm tra qua kênh bạn tin cậy trước khi tiếp tục.', draft: 'Chưa xác nhận và chưa ghi nợ.' };
    put('result-description', descriptions[t.status] || missing);
    put('result-case-id', t.id); put('result-balance', money(state.balance));
    show('resume-transfer', t.status === 'verify'); show('stop-transfer', canRespond());
    setScreen(finalStates.has(t.status) ? 'result' : 'review', moveFocus);
  }
  async function loadCases() {
    const data = await request('/v1/cases');
    if (!Array.isArray(data.cases)) throw new Error('Danh sách ca không hợp lệ.');
    state.cases = data.cases;
    renderCases();
    return data.cases;
  }
  function renderCases() {
    const body = $('cases-body'); body.replaceChildren();
    const filter = $('case-filter').value;
    const rows = state.cases.filter(c => filter === 'all' || c.status === filter);
    put('case-source-note', `Nguồn: API cùng hệ thống · Không gian ${state.workspace || missing}. Chỉ hiển thị ca của phiên này.`);
    if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.className = 'empty-state'; td.textContent = 'Chưa có ca phù hợp trong không gian này.'; tr.append(td); body.append(tr); }
    for (const c of rows) {
      const fragment = $('case-row-template').content.cloneNode(true);
      const values = { 'case-id': c.id, source: 'API · Tiền mô phỏng', recipient: recipientNames[c.recipient] || missing, amount: money(c.amount), status: statusNames[c.status] || missing, 'previous-action': c.assessment ? c.assessment.action === 'continue' ? 'Cho tiếp tục' : 'Đề nghị xác minh' : missing };
      for (const [name, value] of Object.entries(values)) fragment.querySelector(`[data-field="${name}"]`).textContent = value;
      fragment.querySelector('[data-field="status"]').dataset.status = c.status;
      const button = fragment.querySelector('[data-action="open-case"]'); button.setAttribute('aria-label', `Xem ca ${c.id}`); button.addEventListener('click', () => run(() => openCase(c.id)));
      body.append(fragment);
    }
    controls();
  }
  function clearComparison() {
    for (const letter of ['a', 'b', 'c']) { put(`policy-${letter}-action`, 'Chưa có kết quả'); put(`policy-${letter}-reason`, missing); put(`policy-${letter}-version`, 'Phiên bản chưa tải'); }
    show('policy-b-explain', false);
  }
  async function openCase(id) {
    await loadCases();
    const c = state.cases.find(item => item.id === id);
    if (!c) throw new Error('Không tìm thấy ca trong phiên hiện tại.');
    state.selected = c; detailGeneration++; clearComparison();
    put('detail-case-id', c.id);
    put('detail-source', `API · ${recipientNames[c.recipient] || missing} · ${money(c.amount)} · ${c.createdAt}`);
    put('evidence-one-title', 'Căn cứ hệ thống trả về');
    put('evidence-one-value', c.assessment?.reasons?.join(' ') || missing);
    put('evidence-one-source', c.assessment ? `Mô hình ${c.assessment.modelVersion} · Chính sách ${c.assessment.policyVersion}` : missing);
    put('evidence-two-title', 'Số đo thao tác đã lưu');
    put('evidence-two-value', c.assessment ? c.assessment.coverage === 'sufficient' ? 'Chính sách đã dùng bốn số đo dưới đây' : 'Chính sách không dùng số đo thao tác cho ca này' : missing);
    put('evidence-two-source', 'Nguồn: bốn số tổng hợp ví gửi kèm lúc xác nhận.');
    for (const [key, [, format]] of Object.entries(measures)) put(`detail-${key}`, Number.isFinite(c.features?.[key]) ? format(c.features[key]) : 'Không đo');
    put('detail-previous-action', c.assessment ? c.assessment.action === 'continue' ? 'Cho tiếp tục' : 'Đề nghị xác minh' : missing);
    put('detail-user-label', choiceNames[c.finalChoice] || (c.status === 'completed' ? 'Xác nhận, ví không hỏi thêm' : 'Chưa chọn'));
    put('detail-status', statusNames[c.status] || missing);
    put('feedback-status', c.review ? `Đánh giá đã lưu: ${reviewNames[c.review]}` : 'Chưa ghi nhận đánh giá.');
    $('review-label').value = c.review || '';
    show('case-detail', true); controls(); focus('case-heading');
  }
  const reviewNames = { checked: 'Đã đối chiếu', follow_up: 'Cần theo dõi', false_alarm: 'Cảnh báo nhầm' };
  async function reconcile() {
    await session();
    await loadCases();
    if (state.transfer) {
      const c = state.cases.find(item => item.id === state.transfer.id);
      if (!c) throw new Error('Không tìm thấy giao dịch trong phiên này. Không gửi lại giao dịch tự động.');
      state.transfer = { id: c.id, status: c.status, assessment: c.assessment, context: c.context, balance: state.balance };
    }
    renderTransfer();
  }
  async function run(fn) {
    if (state.busy) return;
    tick(); state.busy = true; tick(); controls();
    try { await fn(); }
    catch (e) { error(e.message || 'Chưa thể hoàn tất thao tác.', !e.status || e.status >= 500 || e.status === 401); }
    finally { tick(); state.busy = false; tick(); controls(); }
  }
  function operation(kind, path, body) { return { kind, path, body, key: uuid() }; }
  async function send(op) {
    if (state.pending && state.pending !== op) throw new Error('Hãy kiểm tra yêu cầu đang chờ trước khi gửi thao tác mới.');
    state.pending = op; state.uncertain = true; save(); controls();
    let result;
    try { result = await request(op.path, 'POST', op.body, op.key); }
    catch (e) {
      // A 409 may mean a simultaneous request with this key is still committing.
      if (e.status && e.status < 500 && ![409, 429].includes(e.status)) { state.pending = null; state.uncertain = false; save(); }
      balance(null); error(e.message, true); throw e;
    }
    if (['create', 'confirm', 'respond'].includes(op.kind)) {
      if (typeof result.id !== 'string' || !statusNames[result.status]) throw new Error('Trạng thái giao dịch trả về không hợp lệ. Hãy kiểm tra lại.');
      state.transfer = result;
    }
    state.pending = null; save();
    // Idempotent replay may contain an old balance. Always fetch the current session balance.
    balance(null);
    await reconcile();
    state.uncertain = false; show('network-alert', false); save(); controls();
    return result;
  }
  function validate() {
    clearError(); let first = null;
    const rules = [
      ['recipient-bank', v => v.trim().length > 0 && v.length <= 120, 'Nhập ngân hàng nhận, tối đa 120 ký tự.'],
      ['recipient-account', v => /^[0-9]{1,40}$/.test(v), 'Nhập số tài khoản gồm 1–40 chữ số.'],
      ['recipient-name', v => v.trim().length > 0 && v.length <= 120, 'Nhập tên người nhận, tối đa 120 ký tự.'],
      ['amount', v => /^[0-9]+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) > 0, 'Nhập số tiền VND nguyên dương trong giới hạn số nguyên an toàn.']
    ];
    for (const [id, test, message] of rules) {
      const input = $(id); input.setCustomValidity('');
      const good = test(input.value); input.setCustomValidity(good ? '' : message);
      input.setAttribute('aria-invalid', String(!good)); put(`${id}-error`, good ? '' : message); show(`${id}-error`, !good);
      if (!good && !first) first = input;
    }
    if ($('transfer-note').value.length > 140 && !first) first = $('transfer-note');
    if (first || !$('transfer-form').checkValidity()) { error('Vui lòng kiểm tra các trường được đánh dấu.'); (first || $('transfer-form').querySelector(':invalid')).focus(); return false; }
    return true;
  }
  async function createTransfer() {
    if (!validate() || state.transfer || state.pending || state.uncertain) return;
    state.editing = false;
    $('verified-officially').checked = false; state.answeredNo = false;
    state.snapshot = { bank: $('recipient-bank').value.trim(), account: $('recipient-account').value, name: $('recipient-name').value.trim(), amount: Number($('amount').value), note: $('transfer-note').value.trim() };
    await send(operation('create', '/v1/transfers', { recipient: state.recipient, amount: state.snapshot.amount }));
    renderTransfer(true); announce('Đã tạo bản nháp. Hãy xem lại trước khi xác nhận.');
  }
  async function respond(choice) {
    if (!canRespond() || state.uncertain) return;
    await send(operation('respond', `/v1/transfers/${encodeURIComponent(state.transfer.id)}/respond`, { choice }));
    renderTransfer(true); announce(statusNames[state.transfer.status]);
  }
  async function confirmTransfer() {
    if (!state.transfer || state.uncertain) return;
    if (state.transfer.status === 'verify') {
      if (!$('verified-officially').checked) return;
      return respond('verified');
    }
    if (state.transfer.status !== 'draft') return;
    await send(operation('confirm', `/v1/transfers/${encodeURIComponent(state.transfer.id)}/confirm`, { features: features() }));
    renderTransfer(true); announce(statusNames[state.transfer.status]);
  }
  async function editTransfer() {
    if (!canRespond()) return;
    tick(); if (metrics) metrics.editReturns++;
    await respond('cancel');
    if (state.transfer.status !== 'cancelled') return;
    state.transfer = null; state.snapshot = null; state.editing = true; save(); setScreen('entry', true); paintMetrics();
  }
  function newTransfer() {
    if (state.pending || state.uncertain || state.transfer && !finalStates.has(state.transfer.status)) return;
    state.transfer = null; state.snapshot = null; state.editing = false;
    for (const id of ['recipient-bank', 'recipient-account', 'recipient-name', 'amount', 'transfer-note']) { $(id).value = ''; $(id).setCustomValidity(''); $(id).removeAttribute('aria-invalid'); }
    for (const id of ['recipient-bank-error', 'recipient-account-error', 'recipient-name-error', 'amount-error']) show(id, false);
    selectRecipient('new'); resetMetrics(); clearError(); save(); previewAmount(); setScreen('entry', true);
  }
  function selectRecipient(type) {
    state.recipient = type;
    const demo = {
      friend: ['0000000101', 'Minh An · người thân'],
      tuition: ['0000000202', 'Trường An Minh · học phí'],
      new: ['0000000303', 'Người nhận thử']
    }[type];
    if (demo) {
      $('recipient-bank').value = 'Ngân hàng mô phỏng';
      $('recipient-account').value = demo[0];
      $('recipient-name').value = demo[1];
    }
    for (const button of document.querySelectorAll('.recipient-choice')) button.setAttribute('aria-pressed', String((button.dataset.recipientType === 'family' ? 'friend' : button.dataset.recipientType) === type));
  }
  function previewAmount() {
    const value = $('amount').value;
    put('amount-preview', /^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value)) ? money(Number(value)) : 'Nhập số tiền nguyên bằng đồng Việt Nam.');
  }
  function offerRecovery() {
    $('recovery-options')?.remove();
    const box = document.createElement('div'); box.id = 'recovery-options'; box.className = 'notice notice-warning';
    const text = document.createElement('p'); text.textContent = 'Đã tải trạng thái máy chủ. Trình duyệt không lưu số tiền, người nhận hoặc dữ liệu thao tác để phát lại sau tải trang. Chọn đúng mã ca để tiếp tục; nếu chưa có ca, kiểm tra lại trước khi tạo mới.'; box.append(text);
    for (const c of state.cases) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'button button-secondary';
      b.textContent = `${c.id} · ${recipientNames[c.recipient]} · ${money(c.amount)} · ${statusNames[c.status]}`;
      b.addEventListener('click', () => run(async () => {
        await reconcile();
        const current = state.cases.find(item => item.id === c.id);
        if (!current) throw new Error('Ca không còn trong phiên hiện tại.');
        state.transfer = { ...current, balance: state.balance }; state.pending = null; state.uncertain = false;
        box.remove(); show('network-alert', false); save(); renderTransfer(true);
      })); box.append(b);
    }
    $('network-alert').after(box);
  }
  async function sync() {
    await reconcile();
    const op = state.pending;
    if (op) {
      const t = state.transfer;
      const done = op.kind === 'confirm' && t && (t.assessment || finalStates.has(t.status)) || op.kind === 'respond' && t && (finalStates.has(t.status) || op.choice === 'verified' && t.status === 'completed');
      if (done) { state.pending = null; }
      else if (op.kind === 'review') {
        const id = decodeURIComponent(op.path.split('/')[3]);
        const c = state.cases.find(item => item.id === id);
        if (op.body && c?.review === op.body.review) state.pending = null;
        else if (op.body) await send(op);
        else { state.pending = null; announce('Đã đối chiếu nhãn hiện tại. Bạn có thể mở lại ca để ghi nhận đánh giá.'); }
      } else if (op.body && !op.noReplay) await send(op);
      else if (op.kind === 'respond' && op.choice) { op.body = { choice: op.choice }; await send(op); }
      else if (op.kind === 'confirm' && t?.status === 'draft') {
        // Do not invent or persist telemetry. Holding/cancelling remains safe after reconciliation.
        state.pending = null;
        announce('Giao dịch vẫn là bản nháp. Dữ liệu thao tác trước tải trang không được khôi phục. Hãy xem lại trạng thái trước khi tiếp tục.');
      } else { offerRecovery(); state.uncertain = true; save(); return; }
    }
    state.uncertain = false; save(); show('network-alert', false); renderTransfer();
    announce('Đã cập nhật trạng thái và số dư hiện tại.');
  }
  async function compare() {
    if (!state.selected) return;
    const id = state.selected.id, generation = detailGeneration;
    const data = await request(`/v1/cases/${encodeURIComponent(id)}/compare`, 'POST', {}, uuid());
    if (generation !== detailGeneration || state.selected?.id !== id) return;
    const comparison = data.compare || data;
    for (const [letter, a] of [['a', comparison.baseline], ['b', comparison.combined], ['c', comparison.phase]]) {
      put(`policy-${letter}-action`, a?.action === 'continue' ? 'Cho tiếp tục' : a?.action === 'verify' ? 'Đề nghị xác minh' : missing);
      const fallback = letter === 'c' && a && a.policyVersion === comparison.combined?.policyVersion;
      put(`policy-${letter}-reason`, fallback ? 'Ca này thiếu dữ liệu theo bước. Hiển thị lại quyết định hiện hành.' : a?.reasons?.join(' ') || missing);
      put(`policy-${letter}-version`, a ? `Mô hình ${a.modelVersion} · Chính sách ${a.policyVersion}` : missing);
    }
    const e = comparison.explain;
    show('policy-b-explain', !!e);
    if (e) {
      const number = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value);
      const parts = [`Khoảng cách tới bộ tham chiếu ${number(e.distance)}, ngưỡng ${number(e.threshold)}.`];
      if (e.foregroundDistance !== null) parts.push(`Khi bỏ hai số đo trang bị ẩn: ${number(e.foregroundDistance)}.`);
      if (e.deviations.length) parts.push('Lệch nhiều nhất: ' + e.deviations.map(d => `${measures[d.feature][0]} ${measures[d.feature][1](d.value)}, ba phiên gần nhất trung bình ${measures[d.feature][1](d.nearestMean)}`).join('; ') + '.');
      parts.push('Ba phiên tham chiếu gần nhất: ' + e.nearest.map(r => `xem lại ${sec(r.reviewVisibleMs)}, sửa ${times(r.editReturns)}, ẩn ${times(r.hiddenCount)}`).join(' · ') + '.');
      put('policy-b-explain', parts.join(' '));
    }
    announce('Đã tải ba kết quả và phần giải thích khoảng cách.');
  }
  async function recordReview() {
    if (!state.selected || !$('false-positive-form').reportValidity()) return;
    const id = state.selected.id, value = $('review-label').value;
    await send(operation('review', `/v1/cases/${encodeURIComponent(id)}/review`, { review: value }));
    if (state.selected?.id === id) await openCase(id);
    put('feedback-status', `Đã lưu: ${reviewNames[value]}.`);
    announce('Đã ghi nhận đánh giá cho ca.');
  }
  // Consent starts off; only aggregate counters enter the confirmation payload.
  $('telemetry-consent').checked = false;
  selectRecipient('new');
  // Capture genuine business actions before run() freezes collection. No key events or values are recorded.
  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button || button.disabled || !button.closest('#customer-workspace') || button.closest('.consent-box') || button.closest('#lookup-panel') || button.id === 'review-consent-off') return;
    if (button.matches('[data-amount]') && state.screen === 'entry') { tick(); amountStarted = true; tick(); }
    if (button.matches('.recipient-choice, [data-amount], #review-button, #confirm-transfer, #verify-transfer, #review-stop, #stop-transfer, #edit-recipient, #invoice-open, #official-channel, .answer')) meaningful();
  }, true);
  $('amount').addEventListener('focus', event => {
    if (!event.isTrusted || state.screen !== 'entry' || state.busy) return;
    tick(); amountStarted = true; tick(); meaningful();
  });
  $('amount').addEventListener('input', event => {
    if (!event.isTrusted) return;
    tick(); amountStarted = true; tick(); meaningful();
  });
  document.addEventListener('focusin', () => tick());
  document.addEventListener('focusout', () => { tick(); queueMicrotask(tick); });
  window.addEventListener('blur', () => { tick(); away = true; tick(); });
  window.addEventListener('focus', () => { tick(); away = false; tick(); });
  window.addEventListener('offline', () => tick());
  $('invoice-open').addEventListener('click', () => openAuxiliary('invoice'));
  $('official-channel').addEventListener('click', () => openAuxiliary('official'));
  $('lookup-return').addEventListener('click', closeAuxiliary);
  // Có / Chưa chắc: dừng lệnh ngay. Không: mở ô tự xác nhận rồi mới cho tiếp tục.
  for (const id of ['answer-yes', 'answer-unsure']) $(id).addEventListener('click', () => run(() => respond('hold')));
  $('answer-no').addEventListener('click', () => { state.answeredNo = true; renderTransfer(); focus('verified-officially'); });
  $('verified-officially').addEventListener('change', event => { if (event.isTrusted) meaningful(); controls(); });
  $('review-consent-off').addEventListener('click', () => { $('telemetry-consent').checked = false; consentChanged(); });
  $('transfer-form').addEventListener('submit', e => { e.preventDefault(); if (e.isTrusted) meaningful(); run(createTransfer); });
  $('false-positive-form').addEventListener('submit', e => { e.preventDefault(); run(recordReview); });
  $('telemetry-consent').addEventListener('change', consentChanged);
  $('customer-workspace-button').addEventListener('click', () => switchWorkspace(false));
  $('analyst-workspace-button').addEventListener('click', () => switchWorkspace(true));
  for (const button of document.querySelectorAll('.recipient-choice')) button.addEventListener('click', () => { selectRecipient(button.dataset.recipientType === 'family' ? 'friend' : button.dataset.recipientType); focus('recipient-bank'); });
  for (const button of document.querySelectorAll('[data-amount]')) button.addEventListener('click', () => { $('amount').value = button.dataset.amount; $('amount').setCustomValidity(''); previewAmount(); focus('amount'); });
  for (const input of $('transfer-form').querySelectorAll('input:not(#telemetry-consent)')) input.addEventListener('input', () => { input.setCustomValidity(''); input.removeAttribute('aria-invalid'); if ($(input.id + '-error')) show(input.id + '-error', false); if (input.id === 'amount') previewAmount(); });
  $('confirm-transfer').addEventListener('click', () => run(confirmTransfer));
  $('verify-transfer').addEventListener('click', () => run(() => respond('hold')));
  $('review-stop').addEventListener('click', () => run(() => respond('cancel')));
  $('stop-transfer').addEventListener('click', () => run(() => respond('cancel')));
  $('edit-recipient').addEventListener('click', () => run(editTransfer));
  $('resume-transfer').addEventListener('click', () => { renderTransfer(true); });
  $('new-transfer').addEventListener('click', newTransfer);
  $('retry-sync').addEventListener('click', () => run(sync));
  $('refresh-cases').addEventListener('click', () => run(loadCases));
  $('case-filter').addEventListener('change', renderCases);
  $('compare-policies').addEventListener('click', () => run(compare));
  $('close-case-detail').addEventListener('click', () => { detailGeneration++; state.selected = null; show('case-detail', false); focus('refresh-cases'); controls(); });
  window.addEventListener('online', () => { tick(); if (state.uncertain) announce('Đã có kết nối. Chọn kiểm tra trạng thái để đối chiếu yêu cầu đang chờ.'); });
  window.addEventListener('pageshow', event => { tick(); pageAway = false; away = !document.hasFocus(); tick(); if (event.persisted) run(sync); });
  window.addEventListener('pagehide', () => { tick(); pageAway = true; tick(); save(); });
  resetMetrics(); controls();
  run(async () => {
    await session();
    const saved = state.restore;
    if (saved?.workspace === state.workspace) {
      if (typeof saved.transferId === 'string') state.transfer = { id: saved.transferId, status: 'draft' };
      if (saved.pending && typeof saved.pending.path === 'string' && /^\/v1\/(transfers|cases)(\/[^/]+\/(confirm|respond|review))?$/.test(saved.pending.path) && typeof saved.pending.key === 'string') state.pending = { ...saved.pending };
      state.uncertain = !!state.pending;
    }
    state.restore = null;
    await sync();
    if (!storageOK) error('Trình duyệt không cho lưu mã khôi phục. Giữ trang này mở cho đến khi hệ thống xác nhận trạng thái.', true);
  });
})();
