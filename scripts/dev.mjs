import { createServer } from 'node:http';
import worker from '../dist/server/index.js';
import { localDb } from './local-db.mjs';
import { randomBytes } from 'node:crypto';

// This DB is in memory, so a process-local random secret has the same lifetime.
const env = { DB: localDb(), BANK_SECRET: process.env.BANK_SECRET || randomBytes(32).toString('hex'),
  ANALYST_INVITE: process.env.ANALYST_INVITE ?? randomBytes(12).toString('hex'),
  ANALYST_USERS: process.env.ANALYST_USERS ?? 'chuyenvien',
  PBKDF2_ITERATIONS: process.env.PBKDF2_ITERATIONS || '100000' };
const port = Number(process.env.PORT || 8787);
export const server = createServer(async (req, res) => {
  try {
    const parts = [];
    let length=0;
    for await (const chunk of req) {
      length+=chunk.length;
      if (length>16384 && req.url.startsWith('/v2/')) {
        res.writeHead(413,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        res.end(JSON.stringify({error:'Nội dung quá lớn.'})); return;
      }
      parts.push(chunk);
    }
    const body = parts.length ? Buffer.concat(parts) : undefined;
    const host = req.headers.host || '127.0.0.1:'+server.address().port;
    const base = new URL('http://'+host);
    if (!['localhost','127.0.0.1','[::1]'].includes(base.hostname) || base.port!==String(server.address().port) || base.username || base.password || base.pathname!=='/') {
      res.writeHead(400); res.end(); return;
    }
    const requestHeaders = req.url.startsWith('/v2/') ? {...req.headers,'cf-connecting-ip':req.socket.remoteAddress} : req.headers;
    const request = new Request(new URL(req.url,base), {method:req.method,headers:requestHeaders,body});
    const response = await worker.fetch(request, env, {waitUntil: p => p.catch(console.error)});
    const headers = Object.fromEntries(response.headers);
    if (response.headers.has('set-cookie')) headers['set-cookie'] = response.headers.getSetCookie();
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    res.writeHead(500); res.end();
  }
}).listen(port, '127.0.0.1', () => {
  const actualPort=server.address().port;
  console.log('http://127.0.0.1:'+actualPort+'/bank.html');
  console.log('http://localhost:'+actualPort+'/bank.html');
  console.log('Mã mời chuyên viên (máy dev): '+env.ANALYST_INVITE);
  console.log('Chuyên viên mẫu: '+env.ANALYST_USERS+' (đăng ký tên này trong giao diện).');
});
export function closeDevServer() {
  return new Promise((resolve,reject)=>server.close(error=> { env.DB.close(); error ? reject(error) : resolve(); }));
}
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=> {
  closeDevServer().then(()=>process.exit(0));
  server.closeAllConnections();
});
