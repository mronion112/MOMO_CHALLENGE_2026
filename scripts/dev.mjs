import { createServer } from 'node:http';
import worker from '../dist/server/index.js';
import { localDb } from './local-db.mjs';

const env = { DB: localDb() };
const port = Number(process.env.PORT || 8787);
createServer(async (req, res) => {
  try {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const body = parts.length ? Buffer.concat(parts) : undefined;
    const request = new Request(new URL(req.url, 'http://127.0.0.1:'+port), {method:req.method,headers:req.headers,body});
    const response = await worker.fetch(request, env, {waitUntil: p => p.catch(console.error)});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    res.writeHead(500); res.end();
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:'+port));
