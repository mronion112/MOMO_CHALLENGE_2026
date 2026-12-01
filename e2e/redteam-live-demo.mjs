#!/usr/bin/env node
// Headed, local-only demonstration. Setup may use test helpers; the customer transfer
// and the analyst investigation are performed in the real browser interfaces.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import worker from '../dist/server/index.js';
import { localDb } from '../scripts/local-db.mjs';

const HOUR = 3600000;
const DAY = 86400000;
const args = process.argv.slice(2);
const option = name => { const index = args.indexOf(name); return index < 0 ? null : args[index + 1]; };
const flag = name => args.includes(name);
function help() {
  console.log([
    'TechIn Bank headed red-team UI demo (local synthetic data only)',
    '',
    'Usage:',
    '  node e2e/redteam-live-demo.mjs --scenario account-takeover --headed --keep-open',
    '  node e2e/redteam-live-demo.mjs --scenario benign --headed',
    '  node e2e/redteam-live-demo.mjs --scenario false-positive --headed',
    '',
    'Options:',
    '  --scenario NAME        normal, account-takeover, or false-positive (default: account-takeover)',
    '  --headed                Show the browser window (default)',
    '  --headless              Run without a visible window for browser-capable CI',
    '  --keep-open             Wait at the final analyst screen until Enter or Ctrl+C',
    '  --pause-ms N            Pause after visible UI actions (default: 700)',
    '  --invoice-pause-ms N    Time away from review screen (default: 5000)',
    '  --output-dir PATH       Evidence directory (default: evaluation/results/live-demo/<run>)',
    '  BROWSER_PATH            Optional Chromium, Chrome, or Edge executable path',
    '',
    'The service binds only to 127.0.0.1 and uses fresh in-memory SQLite.'
  ].join('\n'));
}
if (flag('--help') || flag('-h')) { help(); process.exit(0); }

const requestedScenario = option('--scenario') || 'account-takeover';
const scenario = requestedScenario === 'benign' ? 'normal' : requestedScenario;
const pauseMs = Number(option('--pause-ms') || 700);
const invoicePauseMs = Number(option('--invoice-pause-ms') || 5000);
if (!['normal', 'account-takeover', 'false-positive'].includes(scenario)) throw new Error('Unknown scenario: ' + requestedScenario);
if (![pauseMs, invoicePauseMs].every(value => Number.isSafeInteger(value) && value >= 0 && value <= 120000)) {
  throw new Error('Pause values must be safe integers in 0..120000 ms.');
}
const headed = !flag('--headless');
const stamp = new Date().toISOString().replaceAll(':', '').replaceAll('-', '').replaceAll('.', '');
const outputDirectory = resolve(option('--output-dir') || join('evaluation/results/live-demo', scenario + '-' + stamp));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function browserBinary() {
  if (process.env.BROWSER_PATH) {
    if (!existsSync(process.env.BROWSER_PATH)) throw new Error('BROWSER_PATH does not exist: ' + process.env.BROWSER_PATH);
    return process.env.BROWSER_PATH;
  }
  const candidates = process.platform === 'win32'
    ? ['msedge.exe', 'chrome.exe', 'chromium.exe']
    : process.platform === 'darwin'
      ? ['Google Chrome', 'Microsoft Edge', 'Chromium', 'google-chrome', 'chromium']
      : ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable'];
  for (const name of candidates) {
    const found = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { encoding: 'utf8' });
    if (found.status === 0 && found.stdout.trim()) return found.stdout.trim().split(/\r?\n/)[0];
  }
  throw new Error('No Chromium, Chrome, or Edge found. Set BROWSER_PATH to a local browser executable.');
}

function apiClient(base) {
  const cookies = new Map();
  return async (method, path, body) => {
    const headers = { Origin: base, Cookie: [...cookies].map(([key, value]) => key + '=' + value).join('; ') };
    if (body !== undefined) Object.assign(headers, { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() });
    const response = await fetch(base + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    for (const value of response.headers.getSetCookie()) {
      const [pair] = value.split(';'); const index = pair.indexOf('=');
      if (index >= 0) cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(method + ' ' + path + ': HTTP ' + response.status + ' ' + (result.error || ''));
    return result;
  };
}

function identity() { return 'dm' + randomBytes(8).toString('hex'); }
async function register(base, displayName, username = identity()) {
  const call = apiClient(base);
  const password = 'DemoOnly!' + crypto.randomUUID();
  const body = await call('POST', '/v2/auth/register', {
    username, displayName, password, pin: '246810',
    ...(username === 'demo_analyst' ? { inviteCode: 'demo-local-invite' } : {})
  });
  return { call, username, password, pin: '246810', account: body.account };
}

async function apiPay(person, payee, amount, note) {
  const draft = await person.call('POST', '/v2/transfers', {
    fromAccountId: person.account.id, toNumber: payee.number, amount, note
  });
  // Setup history at human speed so the API seed does not trigger a bot-speed rule.
  virtualOffset += 5000;
  let otp;
  if (draft.requirements?.otp) {
    await person.call('POST', '/v2/transfers/' + draft.id + '/otp', {});
    const inbox = await person.call('GET', '/v2/sandbox/otp-inbox');
    otp = inbox.messages.find(message => message.transferId === draft.id)?.code;
    assert.match(otp || '', /^\d{6}$/);
  }
  const result = await person.call('POST', '/v2/transfers/' + draft.id + '/confirm', {
    pin: person.pin, features: null, ...(otp ? { otp } : {})
  });
  assert.equal(result.status, 'completed', 'Synthetic seed transfer did not complete.');
  return result;
}

class BrowserTab {
  constructor(socket, label, delay) {
    this.socket = socket; this.label = label; this.delay = delay; this.serial = 0;
    this.pending = new Map(); this.errors = [];
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const task = this.pending.get(message.id); this.pending.delete(message.id);
        if (message.error) task?.reject(new Error(message.error.message + ' (' + this.label + ')'));
        else task?.resolve(message.result);
      }
      if (message.method === 'Runtime.exceptionThrown') this.errors.push(message.params.exceptionDetails?.text || 'runtime exception');
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error' && !message.params.entry.url?.endsWith('/favicon.ico')) {
        this.errors.push({ text: message.params.entry.text, url: message.params.entry.url || '' });
      }
    };
  }
  static async open(url, label, delay) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket timeout: ' + label)), 10000);
      socket.onopen = () => { clearTimeout(timer); resolve(); };
      socket.onerror = event => { clearTimeout(timer); reject(new Error('WebSocket failed: ' + label + ' ' + (event.message || ''))); };
    });
    const tab = new BrowserTab(socket, label, delay);
    await tab.command('Page.enable'); await tab.command('Runtime.enable');
    await tab.command('Network.enable'); await tab.command('Log.enable');
    return tab;
  }
  command(method, params = {}, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const id = ++this.serial;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method + ' (' + this.label + ')')); }, timeoutMs);
      this.pending.set(id, {
        resolve: value => { clearTimeout(timer); resolve(value); },
        reject: error => { clearTimeout(timer); reject(error); }
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error('Browser script failed (' + this.label + '): ' + result.exceptionDetails.text);
    return result.result.value;
  }
  async waitFor(expression, description, timeoutMs = 20000) {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (await this.evaluate(expression)) return;
      await sleep(100);
    }
    throw new Error('Timed out waiting for ' + description + ' (' + this.label + ')');
  }
  async navigate(url) {
    await this.command('Page.navigate', { url });
    await this.waitFor('document.readyState === "complete"', 'document load');
  }
  async clickAt(x, y) {
    await this.command('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.command('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.command('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(this.delay);
  }
  async clickText(text, selector = 'button, a') {
    const rect = await this.evaluate('(()=>{const e=[...document.querySelectorAll(' + JSON.stringify(selector) +
      ')].find(n=>n.getClientRects().length&&n.textContent.trim()===' + JSON.stringify(text) +
      ');if(!e)return null;e.scrollIntoView({block:"center",inline:"nearest"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    assert.ok(rect, 'Visible UI control not found: ' + text + ' (' + this.label + ')');
    await this.clickAt(rect.x, rect.y);
  }
  async clickSelector(selector, index = 0) {
    const rect = await this.evaluate('(()=>{const e=document.querySelectorAll(' + JSON.stringify(selector) + ')[' + index +
      '];if(!e||!e.getClientRects().length)return null;e.scrollIntoView({block:"center",inline:"nearest"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    assert.ok(rect, 'Visible UI element not found: ' + selector + '[' + index + '] (' + this.label + ')');
    await this.clickAt(rect.x, rect.y);
  }
  async fill(selector, value) {
    await this.clickSelector(selector);
    await this.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Control', code: 'Control', modifiers: 2 });
    await this.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2 });
    await this.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2 });
    await this.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Control', code: 'Control', modifiers: 0 });
    await this.command('Input.insertText', { text: String(value) });
    await sleep(Math.min(120, this.delay));
  }
  async screenshot(path) {
    const shot = await this.command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, optimizeForSpeed: true }, 45000);
    await writeFile(path, Buffer.from(shot.data, 'base64'));
    return path;
  }
  async text() { return this.evaluate('document.querySelector("main")?.innerText || document.body.innerText'); }
  close() { this.socket.close(); }
}

const db = localDb();
const env = {
  DB: db, BANK_SECRET: randomBytes(32).toString('hex'),
  ANALYST_USERS: 'demo_analyst', ANALYST_INVITE: 'demo-local-invite', PBKDF2_ITERATIONS: '100000'
};
let virtualOffset = 0;
const realNow = Date.now.bind(Date);
Date.now = () => realNow() + virtualOffset;
const server = createServer(async (req, res) => {
  try {
    const parts = [];
    for await (const part of req) parts.push(part);
    const host = req.headers.host || '127.0.0.1:' + server.address().port;
    const base = 'http://' + host;
    const headers = { ...req.headers, 'cf-connecting-ip': req.socket.remoteAddress || '127.0.0.1' };
    const request = new Request(new URL(req.url, base), {
      method: req.method, headers,
      ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: Buffer.concat(parts) })
    });
    const response = await worker.fetch(request, env, { waitUntil: promise => promise.catch(() => {}) });
    const responseHeaders = Object.fromEntries(response.headers);
    if (response.headers.has('set-cookie')) responseHeaders['set-cookie'] = response.headers.getSetCookie();
    res.writeHead(response.status, responseHeaders); res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error.message }));
  }
});

let browser, customerTab, analystTab, profile, keepProfile = false;
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const analyst = await register(base, 'Giám Sát Demo', 'demo_analyst');
  let customer, recipient, amount, customerName;
  if (scenario === 'normal' || scenario === 'account-takeover') {
    customerName = scenario === 'normal' ? 'Khách Hàng Quen' : 'Khách Mô Phỏng';
    customer = await register(base, customerName);
    const directory = (await customer.call('GET', '/v2/sandbox/directory')).accounts;
    const relative = directory.find(item => item.category === 'relative');
    const school = directory.find(item => item.category === 'school');
    assert.ok(relative && school, 'Local sandbox directory is missing curated recipients.');
    await apiPay(customer, relative, 200000, 'Giao dịch mẫu tạo lịch sử');
    recipient = scenario === 'normal' ? relative : school;
    virtualOffset += 25 * HOUR;
    if (scenario === 'account-takeover') {
      await customer.call('POST', '/v2/auth/login', { username: customer.username, password: customer.password });
      const nextPassword = 'DemoAttacker!' + crypto.randomUUID();
      await customer.call('POST', '/v2/me/password', { current: customer.password, next: nextPassword });
      customer.password = nextPassword;
      amount = Math.floor((20000000 - 200000) * 0.95);
    } else amount = 150000;
  } else {
    customerName = 'Khách Học Phí';
    customer = await register(base, customerName);
    const directory = (await customer.call('GET', '/v2/sandbox/directory')).accounts;
    recipient = directory.find(item => item.category === 'school');
    assert.ok(recipient, 'Local sandbox directory is missing the curated school recipient.');
    amount = 2000000;
  }

  const executable = browserBinary();
  profile = await mkdtemp(join(tmpdir(), 'techin-live-demo-'));
  const launchArgs = [
    '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-extensions',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1440,960',
    ...(headed ? [] : ['--headless=new']),
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank'
  ];
  browser = spawn(executable, launchArgs, { stdio: 'ignore', windowsHide: !headed });
  browser.on('error', error => console.error('Browser launch error (' + basename(executable) + '): ' + error.message));
  let port = null;
  const portFile = join(profile, 'DevToolsActivePort');
  for (let attempt = 0; attempt < 150; attempt++) {
    if (browser.exitCode !== null) throw new Error('Browser exited with status ' + browser.exitCode + '.');
    try { port = (await readFile(portFile, 'utf8')).split(/\r?\n/)[0]; if (port) break; } catch {}
    await sleep(100);
  }
  assert.ok(port, 'Browser did not expose its DevTools port.');
  const devtools = 'http://127.0.0.1:' + port;
  async function openTarget(url, label) {
    const response = await fetch(devtools + '/json/new?' + encodeURIComponent(url), { method: 'PUT' });
    if (!response.ok) throw new Error('Could not open ' + label + ' tab: HTTP ' + response.status);
    const target = await response.json();
    return BrowserTab.open(target.webSocketDebuggerUrl, label, pauseMs);
  }
  await mkdir(outputDirectory, { recursive: true });
  customerTab = await openTarget(base + '/bank.html', 'customer');
  console.log('Demo scenario: ' + scenario);
  console.log('Local application: ' + base + '/bank.html');
  console.log('Evidence directory: ' + outputDirectory);
  console.log('Browser: ' + executable + (headed ? ' (headed)' : ' (headless)'));

  await customerTab.waitFor('!!document.querySelector(".welcome")', 'customer welcome screen');
  await customerTab.screenshot(join(outputDirectory, '01-customer-welcome.png'));
  await customerTab.clickText('Đăng nhập', 'a');
  await customerTab.waitFor('!!document.querySelector("#username") && !!document.querySelector("#password")', 'customer login form');
  await customerTab.fill('#username', customer.username);
  await customerTab.fill('#password', customer.password);
  await customerTab.clickText('Đăng nhập');
  await customerTab.waitFor('!!document.querySelector(".quick-actions a[href=\\"#/transfer\\"]")', 'customer home');
  await customerTab.screenshot(join(outputDirectory, '02-customer-home.png'));
  const balanceBefore = await customerTab.evaluate('document.querySelector("#account-balance")?.textContent || ""');

  await customerTab.clickSelector('.quick-actions a[href="#/transfer"]');
  await customerTab.waitFor('!!document.querySelector("#toNumber")', 'recipient form');
  const payeeRow = await customerTab.evaluate('(()=>[...document.querySelectorAll(".recipient")].findIndex(row=>row.textContent.includes(' +
    JSON.stringify(recipient.displayName) + ')&&row.textContent.includes(' + JSON.stringify(recipient.number) + ')))()');
  assert.ok(payeeRow >= 0, 'Selected synthetic payee should be present in the real app directory list.');
  await customerTab.clickSelector('.recipient', payeeRow);
  await customerTab.waitFor('!!document.querySelector("#payee")', 'recipient lookup', 5000);
  await customerTab.clickText('Tiếp tục');
  await customerTab.waitFor('!!document.querySelector("#amount")', 'amount form');
  await customerTab.fill('#amount', String(amount));
  await customerTab.fill('#note', scenario === 'false-positive' ? 'Học phí, đang đối chiếu hóa đơn mẫu' : 'Giao dịch mô phỏng');
  await customerTab.clickText('Xem lại');
  await customerTab.waitFor('document.querySelector("main")?.innerText.includes("Xem lại giao dịch")', 'transaction review');
  await customerTab.screenshot(join(outputDirectory, '03-transfer-review.png'));
  const screenshots = ['01-customer-welcome.png', '02-customer-home.png', '03-transfer-review.png'];
  if (scenario === 'normal') await sleep(Math.max(2200, pauseMs));

  if (scenario === 'false-positive') {
    await customerTab.clickText('Tra hóa đơn mẫu');
    await customerTab.waitFor('document.querySelector("main")?.innerText.includes("Hóa đơn mẫu")', 'invoice lookup panel');
    await customerTab.screenshot(join(outputDirectory, '04-invoice-review.png'));
    screenshots.push('04-invoice-review.png');
    await sleep(invoicePauseMs);
    await customerTab.clickText('Quay lại xem giao dịch');
  }
  await customerTab.clickText('Nhập PIN');
  await customerTab.waitFor('document.querySelectorAll(".pin-boxes input").length === 6', 'PIN entry');
  await customerTab.clickSelector('.pin-boxes input', 0);
  for (const digit of customer.pin) await customerTab.command('Input.insertText', { text: digit });
  await customerTab.clickText('Xác nhận PIN');
  await customerTab.waitFor('!!document.querySelector("#otp") || !!document.querySelector("main h2")', 'risk response or OTP');
  if (await customerTab.evaluate('!!document.querySelector("#otp")')) {
    await customerTab.waitFor('/\\d{6} · hết hạn/.test(document.querySelector("main")?.innerText || "")', 'displayed sandbox OTP');
    const shown = await customerTab.text();
    const otp = shown.match(/(\d{6}) · hết hạn/)?.[1];
    assert.match(otp || '', /^\d{6}$/, 'The app must expose its simulated OTP in the real customer UI.');
    await customerTab.fill('#otp', otp);
    const otpShot = String(screenshots.length + 1).padStart(2, '0') + '-otp-confirmation.png';
    await customerTab.screenshot(join(outputDirectory, otpShot));
    screenshots.push(otpShot);
    await customerTab.clickText('Xác nhận chuyển tiền');
  }
  await customerTab.waitFor(
    'document.querySelector("main h2") && !["Xác nhận PIN","Xác nhận OTP","Đang tải…"].includes(document.querySelector("main h2").textContent.trim())',
    'customer decision', 30000
  );
  await sleep(pauseMs);
  const customerText = await customerTab.text();
  const customerHeading = await customerTab.evaluate('document.querySelector("main h2")?.textContent.trim() || ""');
  const decisionShot = String(screenshots.length + 1).padStart(2, '0') + '-customer-decision.png';
  await customerTab.screenshot(join(outputDirectory, decisionShot));
  screenshots.push(decisionShot);
  const customerDecision = {
    heading: customerHeading, responseText: customerText,
    indicatesCompleted: customerText.includes('Chuyển tiền hoàn tất'),
    indicatesHardStop: customerText.includes('Đã dừng để kiểm tra') || customerText.includes('Tạm khóa chuyển tiền'),
    indicatesVerification: customerText.includes('Dừng một nhịp để xác minh')
  };
  if (scenario === 'normal') assert.equal(customerDecision.indicatesCompleted, true, 'Known-recipient normal payment should complete.');
  if (scenario === 'account-takeover') assert.ok(customerDecision.indicatesHardStop || customerDecision.indicatesVerification,
    'Takeover should be escalated; actual UI showed: ' + customerHeading);
  await customerTab.clickText('Về trang chủ', 'a');
  await customerTab.waitFor('!!document.querySelector("#account-balance")', 'post-transfer balance on home');
  const balanceAfter = await customerTab.evaluate('document.querySelector("#account-balance").textContent');
  customerDecision.balanceBefore = balanceBefore;
  customerDecision.balanceAfter = balanceAfter;
  if (customerDecision.indicatesHardStop || customerDecision.indicatesVerification) assert.equal(balanceAfter, balanceBefore, 'A stopped or pending transfer must leave simulated balance unchanged.');

  // Customer and analyst share an origin, so isolate their HTTP-only login sessions
  // inside the temporary browser profile before opening the console tab.
  analystTab = await openTarget('about:blank', 'analyst');
  await analystTab.command('Network.deleteCookies', { name: 'techin_session', url: base + '/console.html' });
  await analystTab.navigate(base + '/console.html');
  await analystTab.waitFor('!!document.querySelector("#username") && !!document.querySelector("#password")', 'analyst login');
  await analystTab.fill('#username', analyst.username);
  await analystTab.fill('#password', analyst.password);
  await analystTab.clickText('Đăng nhập');
  await analystTab.waitFor('!!document.querySelector("#navigation a[href=\\"#/queue\\"]")', 'analyst console');
  await analystTab.clickText('Hàng chờ', 'a');
  await analystTab.waitFor('document.querySelectorAll(".case-row").length > 0', 'analyst queue');
  const rowIndex = await analystTab.evaluate('(()=>[...document.querySelectorAll(".case-row")].findIndex(row=>row.textContent.includes(' +
    JSON.stringify(customerName) + ')&&row.textContent.includes(' + JSON.stringify(recipient.displayName) + ')))()');
  assert.ok(rowIndex >= 0, 'Analyst queue should contain the transfer made in the customer UI.');
  await analystTab.clickSelector('.case-row', rowIndex);
  await analystTab.waitFor('document.querySelector("main")?.innerText.includes("Lý do theo điểm")', 'case reasons');
  await analystTab.waitFor('document.querySelector(".timeline")?.children.length > 0', 'case timeline');
  const analystShot = String(screenshots.length + 1).padStart(2, '0') + '-analyst-case-detail.png';
  await analystTab.screenshot(join(outputDirectory, analystShot));
  screenshots.push(analystShot);
  const analystEvidence = {
    caseHeading: await analystTab.evaluate('document.querySelector(".queue-layout section:nth-child(2) h2")?.textContent || ""'),
    badge: await analystTab.evaluate('document.querySelector(".queue-layout section:nth-child(2) .badge")?.textContent.trim() || ""'),
    reasons: await analystTab.evaluate('[...document.querySelectorAll(".queue-layout section:nth-child(2) .reason strong")].map(node=>node.textContent.trim())'),
    timelineItems: await analystTab.evaluate('[...document.querySelectorAll(".queue-layout section:nth-child(2) .timeline li")].map(node=>node.innerText)')
  };
  assert.ok(analystEvidence.badge, 'Analyst UI should show the actual action and score.');
  assert.ok(analystEvidence.timelineItems.length, 'Analyst UI should show the actual audit timeline.');
  const consoleEntries = [...customerTab.errors, ...analystTab.errors];
  const isExpectedAuthProbe = entry => typeof entry === 'object' &&
    entry.text === 'Failed to load resource: the server responded with a status of 401 (Unauthorized)' &&
    new URL(entry.url).pathname === '/v2/me';
  const expectedAuthProbes = consoleEntries.filter(isExpectedAuthProbe);
  const jsErrors = consoleEntries.filter(entry => !isExpectedAuthProbe(entry));
  assert.deepEqual(jsErrors, [], 'Browser JavaScript console should have no unexpected errors.');

  const evidence = {
    schemaVersion: 1, demoVersion: 'techin-live-ui-demo-v1', scenario,
    generatedAt: new Date().toISOString(),
    executionBoundary: { host: '127.0.0.1', isolatedInMemorySqlite: true, remoteTargetUsed: false, simulatedMoneyOnly: true },
    customer: { username: customer.username, displayName: customerName, recipient: recipient.displayName, amountVnd: amount, decision: customerDecision },
    analyst: analystEvidence, screenshots, browserErrors: jsErrors, expectedUnauthenticatedSessionProbes: expectedAuthProbes
  };
  await writeFile(join(outputDirectory, 'demo-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log('Customer UI decision: ' + customerHeading);
  console.log('Analyst UI finding: ' + analystEvidence.badge);
  console.log('Reasons: ' + (analystEvidence.reasons.join(', ') || '(none)'));
  console.log('Screenshots and evidence saved to ' + outputDirectory);

  if (flag('--keep-open')) {
    keepProfile = true;
    console.log('Browser is left open on the analyst case. Press Enter here or Ctrl+C to close and clean up.');
    process.stdin.resume();
    await new Promise(resolve => {
      process.stdin.once('data', resolve);
      process.once('SIGINT', resolve);
      process.once('SIGTERM', resolve);
    });
  }
} catch (error) {
  console.error(error.stack || error.message);
  process.exitCode = 1;
} finally {
  customerTab?.close(); analystTab?.close();
  if (browser && browser.exitCode === null) browser.kill();
  if (server.listening) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  Date.now = realNow;
  db.close();
  if (profile && !keepProfile) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  process.stdin.pause();
}
