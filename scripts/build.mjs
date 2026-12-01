import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { build as esbuild } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

// Some managed Windows sandboxes deny Node's anonymous pipes. The same installed
// esbuild CLI works with inherited stdio; keep this fallback local to the build.
let useCli = false;
async function build(options) {
  if (!useCli) {
    try { return await esbuild(options); }
    catch (error) { if (process.platform !== 'win32' || error.code !== 'EPERM') throw error; useCli = true; }
  }
  const nonce = crypto.randomUUID();
  const input = options.stdin ? join(options.stdin.resolveDir, `.nhipan-build-${nonce}.js`) : options.entryPoints[0];
  const output = options.outfile || join(process.cwd(), `.nhipan-build-${nonce}.out.js`);
  try {
    if (options.stdin) await writeFile(input, options.stdin.contents);
    const binary = createRequire(import.meta.url).resolve('@esbuild/win32-x64/esbuild.exe');
    const child = spawnSync(binary, [input, '--bundle', `--format=${options.format}`, `--platform=${options.platform}`, `--target=${options.target}`, `--outfile=${output}`, '--log-level=warning'], {stdio:'inherit'});
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error(`esbuild CLI exited ${child.status}`);
    return options.write === false ? {outputFiles:[{text:await readFile(output,'utf8')}]} : {};
  } finally {
    if (options.stdin) await rm(input, {force:true});
    if (!options.outfile) await rm(output, {force:true});
  }
}

const assets = {};
for (const [name, type] of Object.entries({
  'index.html': 'text/html', 'style.css': 'text/css', 'app.js': 'text/javascript',
  'bank.html': 'text/html', 'console.html': 'text/html'
})) {
  assets['/' + name] = [type, await readFile('web/' + name, 'utf8')];
}
const bank = await build({entryPoints:['web/src/main.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false});
assets['/bank.js'] = ['text/javascript', bank.outputFiles[0].text];
assets['/bank.css'] = ['text/css', (await Promise.all(['tokens','base','components','screens'].map(name => readFile(`web/styles/${name}.css`, 'utf8')))).join('\n')];
// The monitoring console is a separate app: own bundle and stylesheet, shared design tokens.
const consoleApp = await build({entryPoints:['web/console/main.js'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false});
assets['/console.js'] = ['text/javascript', consoleApp.outputFiles[0].text];
assets['/console.css'] = ['text/css', (await Promise.all(['web/styles/tokens.css','web/console/console.css'].map(file => readFile(file, 'utf8')))).join('\n')];
const entry = `
import api from './api/worker.js';
import bankApi from './api/v2/router.js';
const assets = ${JSON.stringify(assets)};
export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/v1/')) return api.fetch(request, env, ctx);
    if (path.startsWith('/v2/')) return bankApi.fetch(request, env, ctx);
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
