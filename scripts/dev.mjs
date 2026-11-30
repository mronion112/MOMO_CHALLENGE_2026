import { createServer } from 'node:http';
import worker from '../dist/server/index.js';
import { localDb } from './local-db.mjs';
import { randomBytes } from 'node:crypto';

// This DB is in memory, so a process-local random secret has the same lifetime.
const env = { DB: localDb(), BANK_SECRET: process.env.BANK_SECRET || randomBytes(32).toString('hex'),
  ANALYST_USERS: process.env.ANALYST_USERS ?? 'chuyenvien',
  PBKDF2_ITERATIONS: process.env.PBKDF2_ITERATIONS || '100000' };
const port = Number(process.env.PORT || 8787);
createServer(async (req, res) => {
  try {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const body = parts.length ? Buffer.concat(parts) : undefined;
    const request = new Request(new URL(req.url, 'http://127.0.0.1:'+port), {method:req.method,headers:req.headers,body});
    const response = await worker.fetch(request, env, {waitUntil: p => p.catch(console.error)});
    const headers = Object.fromEntries(response.headers);
    if (response.headers.has('set-cookie')) headers['set-cookie'] = response.headers.getSetCookie();
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    res.writeHead(500); res.end();
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:'+port));
