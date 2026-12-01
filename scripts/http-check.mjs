import assert from 'node:assert/strict';
import { once } from 'node:events';

// Port 0 lets the OS reserve a free port atomically, without a probe/bind race.
const previousPort=process.env.PORT;
process.env.PORT='0';
const {server,closeDevServer}=await import('./dev.mjs');
if (previousPort===undefined) delete process.env.PORT; else process.env.PORT=previousPort;
try {
  if (!server.listening) await once(server,'listening');
  const port=server.address().port;
  for (const hostname of ['127.0.0.1','localhost']) {
    const origin=`http://${hostname}:${port}`, jar=new Map();
    for (const [file,type] of [['bank.html','text/html'],['bank.js','text/javascript'],['bank.css','text/css']]) {
      const response=await fetch(origin+'/'+file);
      assert.equal(response.status,200);
      assert.equal(response.headers.get('content-type'),type+'; charset=utf-8');
      assert.equal(response.headers.get('content-security-policy'),"default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
      assert.ok((await response.text()).length>100);
    }
    const manifest=await (await fetch(origin+'/manifest.webmanifest')).json();
    assert.equal(manifest.display,'standalone');
    for (const {src} of manifest.icons) {
      const png=await fetch(origin+src);
      assert.equal(png.headers.get('content-type'),'image/png');
      assert.deepEqual([...new Uint8Array(await png.arrayBuffer()).subarray(0,8)],[137,80,78,71,13,10,26,10]);
    }
    async function call(path,body,expected=200,extra={}) {
      const response=await fetch(origin+'/v2/'+path,{method:body===undefined?'GET':'POST',
        headers:{Origin:origin,Cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; '),
          'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID(),...extra},
        body:body===undefined?undefined:JSON.stringify(body)});
      assert.equal(response.headers.get('cache-control'),'no-store');
      assert.equal(response.headers.get('x-content-type-options'),'nosniff');
      for (const cookie of response.headers.getSetCookie()) {
        for (const flag of ['HttpOnly','SameSite=Lax','Path=/']) assert.ok(cookie.includes(flag),cookie);
        assert.ok(!cookie.includes('; Secure'),'local HTTP cookie must work in a browser');
        const [name,value]=cookie.split(';')[0].split('=');
        if (cookie.includes('Max-Age=0')) jar.delete(name); else jar.set(name,value);
      }
      const data=await response.json();
      assert.equal(response.status,expected,`${path}: ${JSON.stringify(data)}`);
      return data;
    }
    const pin='285193';
    const profile=await call('auth/register',{username:'http_'+crypto.randomUUID().slice(0,8),displayName:'Mây Thử',password:'mat-khau-kiem-thu-http',pin},201);
    assert.match(jar.get('nhip_an_session'),/^[a-f0-9]{64}$/);
    assert.match(jar.get('nhip_an_device'),/^[a-f0-9]{64}$/);
    const toNumber=(await call('sandbox/directory')).accounts.find(a=>a.category==='relative').number;
    const draft=await call('transfers',{fromAccountId:profile.account.id,toNumber,amount:1000,note:'HTTP thật'},201);
    assert.equal(draft.requirements.otp,true);
    await call(`transfers/${draft.id}/otp`,{});
    const otp=(await call('sandbox/otp-inbox')).messages.find(m=>m.transferId===draft.id).code;
    await new Promise(resolve=>setTimeout(resolve,4500));
    const completed=await call(`transfers/${draft.id}/confirm`,{pin,otp,features:null});
    assert.equal(completed.status,'completed');
    assert.equal((await call('me')).accounts[0].balance,19999000);
    await call('topups',{accountId:profile.account.id,amount:1},403,{Origin:'https://evil.example'});
    await call('auth/logout',{});
    assert.equal(jar.has('nhip_an_session'),false);
    await call('me',undefined,401);
    console.log(`PASS HTTP ${hostname}: assets/Content-Type/CSP, hai cookie, OTP completed, logout/401, Origin/403`);
  }
} finally {
  await closeDevServer();
  assert.equal(server.listening,false);
  console.log('PASS máy chủ dev đã đóng');
}
