import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const assets = {};
for (const [name, type] of Object.entries({
  'index.html': 'text/html', 'style.css': 'text/css', 'app.js': 'text/javascript',
  'bank.html': 'text/html'
})) {
  assets['/' + name] = [type, await readFile('web/' + name, 'utf8')];
}
const bank = await build({entryPoints:['web/src/main.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false});
assets['/bank.js'] = ['text/javascript', bank.outputFiles[0].text];
assets['/bank.css'] = ['text/css', (await Promise.all(['tokens','base','components','screens'].map(name => readFile(`web/styles/${name}.css`, 'utf8')))).join('\n')];
const entry = `
import api from './api/worker.js';
const assets = ${JSON.stringify(assets)};
export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/v1/')) return api.fetch(request, env, ctx);
    const file = assets[path === '/' ? '/index.html' : path];
    if (!Array.isArray(file)) return new Response('Not found', {status:404});
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    return new Response(request.method === 'HEAD' ? null : file[1],{headers:{
      'Content-Type':file[0]+'; charset=utf-8','Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    }});
  }
};`;
await mkdir('dist/server', { recursive: true });
await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/server/index.js'});
await writeFile('dist/server/package.json', '{"type":"module"}\n');
