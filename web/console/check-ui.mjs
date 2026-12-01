// Browser checks against contract fixtures, not the unfinished lane A server.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../../dist/server/index.js';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) { for (let i = 0; i < 100; i++) { const result = await fn(); if (result) return result; await pause(100); } throw Error('Timed out'); }
const contract = await readFile(new URL('../../contracts/v2.md', import.meta.url), 'utf8');
const examples = [...contract.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
const sample = path => structuredClone(examples.find(e => e.request?.path === path).response.body);
const detail = sample('/v2/cases/t2');
Object.assign(detail.from, { accountId: 'a1', status: 'active' });
Object.assign(detail.to, { accountId: 'a2', flagged: true, reports: 2 });
detail.features = { reviewVisibleMs: 1500, editReturns: 1, hiddenCount: 0, hiddenMs: 0, passive: { payeeEntryMs: 2500, payeePauseCount: 1, payeePasted: 0, amountEntryMs: 1000 } };
let session = null, revision = 0, writes = 0, watch = [];
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/v2/')) {
      let body = ''; for await (const chunk of req) body += chunk;
      const data = body ? JSON.parse(body) : {};
      let status = 200, result = {};
      if (url.pathname === '/v2/auth/login' || url.pathname === '/v2/auth/register') session = data.username === 'customer' ? 'customer' : 'analyst';
      else if (url.pathname === '/v2/auth/logout') session = null;
      else if (!session) { status = 401; result = { error: 'Chưa đăng nhập' }; }
      else if (url.pathname === '/v2/me') result = { role: session, user: { displayName: 'Chuyên viên' }, accounts: [] };
      else if (url.pathname === '/v2/console/summary') result = { windowMs: 86400000, transfers: { total: 100, byAction: { continue: 70, step_up: 10, verify: 10, hold: 7, block: 3 } }, alertsPer1000: 300, heldAmount: 6000000, restrictedAccounts: 3, frozenAccounts: 1, topRules: [{ code: 'PAYEE_FLAGGED', count: 12 }], failedLogins: 5, generatedAt: Date.now() };
      else if (url.pathname === '/v2/console/events') result = { events: Array.from({ length: 50 }, (_, i) => ({ id: `e${i}`, kind: 'risk_decision', at: Date.now() - i * 1000, userDisplayName: 'Mây Thử', transferId: 't2', summary: 'Lệnh được chuyển sang bước xác minh.' })), cursor: null };
      else if (url.pathname === '/v2/cases') { revision++; result = { cases: Array.from({ length: 30 }, (_, i) => ({ ...detail, id: `t${i + (url.searchParams.has('cursor') ? 30 : 0)}`, risk: { ...detail.risk, score: 120 - i } })), nextCursor: url.searchParams.has('cursor') ? null : 'page2' }; }
      else if (url.pathname.endsWith('/compare')) result = sample('/v2/cases/t2/compare');
      else if (url.pathname.endsWith('/review')) { writes++; Object.assign(detail, { review: data.review, reviewNote: data.note }); result = { id: 't2', ...data }; }
      else if (url.pathname.startsWith('/v2/cases/')) result = { ...detail, id: decodeURIComponent(url.pathname.split('/').at(-1)) };
      else if (url.pathname === '/v2/console/watchlist') {
        if (req.method === 'POST') { writes++; watch.push({ accountId: 'a2', number: data.accountNumber, displayName: 'Hạ Sao', reason: data.reason, source: 'analyst', reports: 2 }); status = 201; }
        else result = { entries: watch };
      } else if (url.pathname.startsWith('/v2/console/watchlist/')) { writes++; watch = []; }
      else if (url.pathname.startsWith('/v2/console/accounts/')) { writes++; result = url.pathname.endsWith('/freeze') ? { status: 'frozen' } : url.pathname.endsWith('/unfreeze') ? { status: 'active' } : { restrictedUntil: null }; }
      else { status = 404; result = { error: 'Không tìm thấy' }; }
      res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(result)); return;
    }
    const response = await worker.fetch(new Request(`http://localhost${req.url}`), {}, {});
    res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) { res.writeHead(500); res.end(JSON.stringify({ error: e.message })); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`, profile = await mkdtemp(join(tmpdir(), 'techin-console-'));
const proc = spawn(process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', ...(process.env.BANK_SINGLE_PROCESS ? ['--single-process', '--no-zygote', '--disable-features=NetworkServiceSandbox'] : []), '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-sync', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
proc.on('error', error => console.error('Browser launch:', error.message));
let socket;
try {
  const port = await until(async () => { try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch { return null; } });
  const tabs = await until(async () => { try { const rows = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) })).json(); return rows.some(t => t.type === 'page') ? rows : null; } catch { return null; } });
  socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let seq = 0, accept = false; const pending = new Map(), errors = [];
  socket.onmessage = event => {
    const data = JSON.parse(event.data);
    if (data.id) { const task = pending.get(data.id); pending.delete(data.id); data.error ? task.reject(data.error) : task.resolve(data.result); }
    if (data.method === 'Runtime.exceptionThrown') errors.push(data.params);
    if (data.method === 'Log.entryAdded' && /content security|refused/i.test(data.params.entry.text)) errors.push(data.params.entry);
    if (data.method === 'Page.javascriptDialogOpening') command('Page.handleJavaScriptDialog', { accept }).catch(() => {});
  };
  function command(method, params = {}) { return new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error(`CDP timeout: ${method}`)), 10000); pending.set(++seq, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } }); socket.send(JSON.stringify({ id: seq, method, params })); }); }
  async function js(expression) { const r = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); assert.ok(!r.exceptionDetails, JSON.stringify(r.exceptionDetails)); return r.result.value; }
  const click = label => js(`[...document.querySelectorAll('button')].find(n=>n.textContent===${JSON.stringify(label)}).click()`);
  async function go(route) { await js(`location.hash=${JSON.stringify('#/' + route)}`); await pause(180); }
  async function login(username) { await js(`document.querySelector('#username').value=${JSON.stringify(username)};document.querySelector('#password').value='example-password';document.querySelector('form').requestSubmit()`); }
  await command('Runtime.enable'); await command('Log.enable'); await command('Page.enable');
  await command('Page.navigate', { url: base + '/console.html' });
  await until(() => js("!!document.querySelector('#username')"));
  assert.equal(await js("document.querySelector('#navigation').hidden"), true);
  await login('customer'); await until(() => js("document.body.textContent.includes('Tài khoản này không có quyền giám sát')"));
  assert.equal(await js("!!document.querySelector('a[href=\"/bank.html\"]')"), true);
  await click('Đăng xuất'); await until(() => js("!!document.querySelector('#username')"));
  await js("[...document.querySelectorAll('a')].find(n=>n.textContent==='Đăng ký chuyên viên').click()");
  assert.equal(await js("!!document.querySelector('#invite-code')"), true);
  await js("[...document.querySelectorAll('a')].find(n=>n.textContent==='Về đăng nhập').click()"); await login('analyst');
  await until(() => js("document.body.textContent.includes('100 lệnh')"));
  for (const width of [1280, 768]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const route of ['overview', 'queue', 'watchlist']) {
      await go(route); if (route === 'queue') { await until(() => js("!!document.querySelector('.case-row')")); await js("document.querySelector('.case-row').click()"); await until(() => js("!!document.querySelector('#review-note')")); }
      assert.equal(await js('document.documentElement.scrollWidth <= innerWidth'), true, `${route} overflow at ${width}`);
    }
  }
  await command('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await go('queue'); await until(() => js("!!document.querySelector('.case-row')")); await js("document.querySelector('.case-row').click()");
  await until(() => js("!!document.querySelector('#review-note')"));
  await js("document.querySelector('#review-note').value='Ghi chú chưa lưu';document.querySelector('.case-list').scrollTop=200;window.scrollTo(0,300)");
  const before = revision; await until(() => Promise.resolve(revision > before));
  assert.equal(await js("document.querySelector('#review-note').value"), 'Ghi chú chưa lưu');
  assert.equal(await js("document.querySelector('.case-list').scrollTop"), 200);
  assert.equal(await js('window.scrollY'), 300);
  await click('Tải thêm'); await until(() => js("document.querySelectorAll('.case-row').length===60"));
  await js("document.querySelector('#account-reason').value='Cần xác minh'");
  const oldWrites = writes; await click('Đóng băng'); await pause(200); assert.equal(writes, oldWrites, 'Cancel must not send a write');
  accept = true; await click('Đóng băng'); await until(() => Promise.resolve(writes > oldWrites));
  await go('watchlist'); await js("document.querySelector('#watch-number').value='880000000047';document.querySelector('#watch-reason').value='Cần xác minh';document.querySelector('form').requestSubmit()");
  await until(() => js("!![...document.querySelectorAll('button')].find(n=>n.textContent==='Gỡ')"));
  await click('Gỡ'); await until(() => Promise.resolve(watch.length === 0));
  await go('queue?id=t2'); await until(() => js("document.querySelector('#main').textContent.includes('Ca t2')"));
  assert.deepEqual(errors, []);
  console.log('PASS console browser fixtures: roles, registration, 1280/768px, CSP, polling retains detail/scroll, pagination, confirmation cancel/accept, watchlist, case deep link.');
} finally {
  socket?.close(); proc.kill(); server.close();
  await pause(500); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
