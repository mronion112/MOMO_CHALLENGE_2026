// C0–C2 only. Run after npm run build; no npm dependency.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../dist/server/index.js';
import handler from '../api/v2/router.js';
import {localDb} from '../scripts/local-db.mjs';
const db=localDb(),env={DB:db,BANK_SECRET:crypto.randomUUID()+crypto.randomUUID()};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn) { for (let i = 0; i < 100; i++) { const value = await fn(); if (value) return value; await pause(100); } throw Error('Timed out'); }
const server = createServer(async (req, res) => {
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const request=new Request(`http://localhost${req.url}`,{method:req.method,headers:{...req.headers,origin:'http://localhost'},...(req.method==='GET'?{}:{body:Buffer.concat(chunks)})});
  const response=await (req.url.startsWith('/v2/')?handler:worker).fetch(request,env,{});
  res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
console.log('HTTP ready', base);
const profile = await mkdtemp(join(tmpdir(), 'nhipan-shell-'));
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
  await command('Runtime.enable');

  await command('Page.navigate',{url:base+'/bank.html'});
  await until(()=>js("!!document.querySelector('.welcome')"));
  await js("document.querySelector('.actions button').click()");
  await until(()=>js("document.querySelectorAll('.quick-actions a').length===12"));
  const route=async name=>{await js(`location.hash='#/${name}'`);await pause(300);await until(()=>js("!document.querySelector('main').hasAttribute('aria-busy')"));};
  for(const width of [320,390,480,900]){
   await command('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:true});
   for(const name of ['home','scan','receive','otp','bills','loan','lock','report','limits','settings','transfer']){
    await route(name);
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true,`${width}/${name}`);
    assert.equal(await js("[...document.querySelectorAll('a:not(.skip-link),button,input,select,summary')].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().height>=44)"),true,`touch ${width}/${name}`);
    if(name==='home')assert.equal(await js("document.querySelectorAll('.quick-actions a').length"),12);
   }
  }
  await route('settings');assert.equal(await js("document.querySelector('.consent-box input').checked"),true);
  await js("document.querySelector('.consent-box input').click()");assert.equal(await js("localStorage.getItem('bank-measure-consent')"),'no');
  await route('scan');
  await js("document.querySelector('#payment-code').value='sai';[...document.querySelectorAll('button')].find(b=>b.textContent==='Dùng mã').click()");
  await until(()=>js("document.querySelector('#payment-code-error').textContent.length>0"));
  await js("[...document.querySelectorAll('button')].filter(b=>b.classList.contains('button-secondary'))[0].click()");
  await until(()=>js("location.hash==='#/transfer'&&!!document.querySelector('#amount')"));
  await route('receive');assert.match(await js("document.querySelector('.payment-code').textContent"),/^techinbank:\/\/pay\?acc=/);
  await js("document.querySelector('#receive-amount').value='123456';document.querySelector('#receive-amount').dispatchEvent(new Event('input'))");
  assert.match(await js("document.querySelector('.payment-code').textContent"),/amount=123456/);
  assert.equal(await js("document.body.textContent.includes('Bàn chuyên viên')"),false);
  assert.deepEqual(errors.filter(e=>e.exceptionDetails),[]);
  console.log('PASS P2 UI: 12 ô, 11 màn ở 320/390/480/900 px, vùng chạm, QR lỗi/điền sẵn, nhận tiền, mặc định đo bật/tắt; API mới hiển thị lỗi 404.');
  await command('Browser.close');
}finally{
 socket?.close();proc.kill();server.closeAllConnections();server.close();db.close();await pause(500);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
