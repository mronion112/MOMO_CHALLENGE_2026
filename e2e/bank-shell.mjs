// C0–C2 only. Run after npm run build; no npm dependency.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../dist/server/index.js';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) { for (let i = 0; i < 100; i++) { const value = await fn(); if (value) return value; await pause(100); } throw Error('Timed out'); }
const server = createServer(async (req, res) => {
  const response = await worker.fetch(new Request(`http://localhost${req.url}`, { method:req.method }), {}, {});
  res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
console.log('HTTP ready', base);
const profile = await mkdtemp(join(tmpdir(), 'techin-shell-'));
const proc = spawn(process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
  '--headless=new',...(process.env.BANK_SINGLE_PROCESS ? ['--single-process','--no-zygote','--disable-features=NetworkServiceSandbox'] : []),'--no-sandbox','--disable-gpu','--no-first-run','--disable-sync','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'
], { windowsHide:true, stdio:'ignore' });
proc.on('error', error => console.error('Browser launch:', error.message));
let socket;
try {
  for (const path of ['/', '/app.js', '/style.css', '/bank.html', '/bank.js', '/bank.css']) {
    console.log('Asset', path);
    const response = await fetch(base + path, { signal: AbortSignal.timeout(5000) }); assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
    if (['/', '/app.js', '/style.css'].includes(path)) assert.equal(await response.text(), await readFile(`web/${path === '/' ? 'index.html' : path.slice(1)}`, 'utf8'));
  }
  console.log('Waiting for browser', profile);
  const port = await until(async () => { try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch { return null; } });
  console.log('Browser ready', port);
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })).json();
  console.log('Tabs ready');
  socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error('WebSocket timeout')), 5000); socket.onopen = () => { clearTimeout(timer); resolve(); }; socket.onerror = reject; });
  console.log('CDP connected');
  let id = 0; const pending = new Map(); const errors = []; const requests = [];
  socket.onmessage = event => {
    const data = JSON.parse(event.data);
    if (data.id) { const task = pending.get(data.id); pending.delete(data.id); data.error ? task.reject(data.error) : task.resolve(data.result); }
    if (data.method === 'Runtime.exceptionThrown') errors.push(data.params);
    if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error' && !data.params.entry.url?.endsWith('/favicon.ico')) errors.push(data.params.entry);
    if (data.method === 'Network.requestWillBeSent') requests.push(data.params.request.url);
  };
  const command = (method, params = {}) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error('CDP timeout: ' + method)), 10000); pending.set(++id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } }); socket.send(JSON.stringify({ id, method, params })); });
  const js = async expression => { const result = await command('Runtime.evaluate', { expression, returnByValue:true, awaitPromise:true }); assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails)); return result.result.value; };
  await command('Runtime.enable'); await command('Network.enable'); await command('Log.enable');
  await command('Page.navigate', { url:base + '/bank.html' });
  await until(() => js("!!document.querySelector('.welcome')"));
  assert.equal(await js("document.querySelector('#navigation').hidden"), true);
  await js("location.hash='#/history'"); await until(() => js("location.hash==='#/welcome'"));
  await js("document.querySelector('.actions button').click()");
  await until(() => js("document.querySelectorAll('.entry').length === 5"));
  assert.match(await js("document.querySelector('.balance').textContent"), /20/);
  await js("document.querySelector('.account-card button').click()");
  assert.equal(await js("document.querySelector('.balance').textContent"), '••••••');
  await js("document.querySelector('.account-card button').click()");
  for (const width of [320,390,900]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:850, deviceScaleFactor:1, mobile:true });
    for (const route of ['welcome','login','register','home','transfer','history','notifications','settings','topup','beneficiaries','analyst','unknown']) {
      await js(`location.hash = '#/${route}'`);
      await until(() => js("!document.querySelector('main').hasAttribute('aria-busy') && !!document.querySelector('h1')"));
      await pause(250);
      assert.equal(await js('document.documentElement.scrollWidth <= innerWidth'), true, `${width}/${route}`);
      assert.equal(await js("[...document.querySelectorAll('a:not(.skip-link),button,input,select,summary')].filter(e=>e.getClientRects().length).every(e => e.getBoundingClientRect().height >= 44)"), true, `touch ${width}/${route}`);
      assert.equal(await js("getComputedStyle(document.querySelector('.sandbox')).fontSize"), '12px');
      assert.equal(await js("document.querySelectorAll('.bottom-nav a').length"), 5);
    }
  }
  await js("location.hash='#/register'"); await until(() => js("!!document.querySelector('#pin')"));
  await js("document.querySelector('form').requestSubmit()");
  assert.equal(await js("document.querySelectorAll('[aria-invalid=true]').length"), 4);
  await js("document.querySelector('#username').value='minh_an'; document.querySelector('#displayName').value='<img onerror>'; document.querySelector('#password').value='sample-only-123'; document.querySelector('#pin').value='123456'; document.querySelector('form').requestSubmit()");
  assert.equal(await js("document.querySelector('#displayName').getAttribute('aria-invalid')"), 'true');
  await js("document.querySelector('#displayName').value='Minh An'; document.querySelector('form').requestSubmit()");
  await until(() => js("location.hash === '#/home' && !!document.querySelector('.account-card')"));
  await command('Page.reload'); await until(() => js("document.querySelectorAll('.entry').length === 5"));
  await js("document.querySelector('.account-card > p:not(.balance)').textContent='Nguyễn Hoàng Minh Ánh Nguyễn Hoàng Minh Án'");
  await command('Emulation.setDeviceMetricsOverride', { width:320, height:850, deviceScaleFactor:1, mobile:true });
  assert.equal(await js('document.documentElement.scrollWidth <= innerWidth'), true);

  const click = async text => { await js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b)throw Error('Missing button: '+${JSON.stringify(text)});b.click();})()`); await pause(80); };
  const fill = async (id,value) => js(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const route = async name => { await js(`location.hash='#/${name}'`); await pause(150); await until(()=>js("!document.querySelector('main').hasAttribute('aria-busy')")); };
  const has = async text => js(`document.querySelector('main').textContent.includes(${JSON.stringify(text)})`);
  async function fresh(){await route('welcome');await click('Dùng thử ngay');await until(()=>js("!!document.querySelector('.account-card')"));}
  async function start(number,amount){
    await route('transfer');await fill('toNumber',number);await click('Tra tên');await click('Tiếp tục');await fill('amount',String(amount));await fill('note','Kiểm thử mẫu');await click('Xem lại');
    assert.equal(await has('Xem lại giao dịch'),true);
    await click('Tra hóa đơn mẫu');await click('Trở lại xem lại');
    await click('Nhập PIN');await fill('transfer-pin','123456');await click('Xác nhận PIN');
  }
  async function otp(){await until(()=>js("!!document.querySelector('#otp')"));assert.equal(await has('246810'),true);await fill('otp','246810');await click('Xác nhận chuyển tiền');}
  for(const [action,amount,number,expected] of [
    ['continue',100000,'0000000202','Chuyển tiền hoàn tất'],
    ['step_up',5555555,'0000000202','Ví cần thêm một bước xác nhận'],
    ['verify',100000,'0000000505','Dừng một nhịp để xác minh'],
    ['hold',7777777,'0000000202','Đã dừng để kiểm tra — tiền chưa rời ví'],
    ['block',9999999,'0000000202','Tạm khóa chuyển tiền']
  ]){
    await fresh();await start(number,amount);
    if(action==='verify')await otp();
    assert.equal(await has(expected),true,action);
    if(action==='step_up'){await otp();assert.equal(await has('Chuyển tiền hoàn tất'),true);}
    if(action==='verify'){await click('Chưa chắc');assert.equal(await has('Đã dừng để kiểm tra'),true);}
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true,action);
  }
  await fresh();await start('0000000505',100000);await otp();await click('Không');
  assert.equal(await js("[...document.querySelectorAll('button')].find(b=>b.textContent==='Tôi xác nhận tiếp tục').disabled"),true);
  await js("document.querySelector('#self-confirm').click()");await click('Tôi xác nhận tiếp tục');assert.equal(await has('Chuyển tiền hoàn tất'),true);
  await fresh();await start('0000000505',100000);await otp();await click('Có');assert.equal(await has('Đã dừng để kiểm tra'),true);
  await fresh();await start('0000000303',100000);await otp();assert.equal(await has('Chuyển tiền hoàn tất'),true);
  await fresh();await route('transfer');await fill('toNumber','0000000202');await click('Tra tên');await click('Tiếp tục');await fill('amount','100000');await fill('note','MẪU: mất phản hồi');await click('Xem lại');await click('Nhập PIN');await fill('transfer-pin','123456');await click('Xác nhận PIN');
  assert.equal(await has('Mất phản hồi mô phỏng'),true);assert.equal(await has('Chuyển tiền hoàn tất'),false);await click('Kiểm tra lại trạng thái');assert.equal(await has('Chuyển tiền hoàn tất'),true);
  await route('history');assert.equal(await has('Tải thêm'),true);await click('Tải thêm');await fill('search','Không tồn tại');await click('Áp dụng bộ lọc');assert.equal(await has('Không có giao dịch phù hợp'),true);
  await route('beneficiaries');await fill('contact-number','0000000404');await click('Tra tên');await fill('nickname','Hóa đơn');await click('Thêm danh bạ');assert.equal(await has('Hóa đơn'),true);
  await route('topup');await fill('topup-amount','0');await click('Nạp tiền mô phỏng');assert.equal(await has('Nhập số tiền nguyên dương'),true);await fill('topup-amount','100000');await click('Nạp tiền mô phỏng');assert.equal(await has('Đã nạp thử'),true);
  await route('notifications');await click('Đánh dấu tất cả đã đọc');assert.equal(await has('Chưa đọc'),false);
  await route('settings');assert.equal(await js("document.querySelector('.consent-box input').checked"),false);await js("document.querySelector('.consent-box input').click()");assert.equal(await js("localStorage.getItem('bank-measure-consent')"),'yes');
  await click('Đăng xuất');await until(()=>js("location.hash==='#/welcome'"));assert.equal(await js("document.querySelector('#navigation').hidden"),true);await route('transfer');assert.equal(await js('location.hash'),'#/welcome');

  assert.equal(requests.some(url => /\/v[12]\//.test(url)), false);
  assert.deepEqual(errors, []);
  console.log('PASS C0-C5 five risk actions, OTP, verify answers, history, contacts, topup, notifications, consent, logout; shell: v1 assets identical, CSP, guest, validation, balance toggle, reload, 12 routes at 320/390/900, touch sizes, long name, no API requests/errors');
  await command('Browser.close');
} finally {
  socket?.close(); proc.kill(); server.closeAllConnections(); server.close();
  await pause(500); await rm(profile, { recursive:true, force:true, maxRetries:5, retryDelay:300 });
}
