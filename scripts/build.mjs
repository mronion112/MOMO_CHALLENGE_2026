import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { build as esbuild } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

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
// Home-screen install: a manifest and PNG icons drawn here from the brand mark (two white bars on
// indigo, the same geometry as the SVG in bank.html), so no binary files live in the repository.
function icon(size) {
  const bars = [[9.5, 8, 4.5, 16], [18, 13, 4.5, 11]], r = 2.25, k = 32 / size;
  const inBar = (x, y) => bars.some(([bx, by, w, h]) => {
    const dx = Math.max(bx + r - x, 0, x - (bx + w - r)), dy = Math.max(by + r - y, 0, y - (by + h - r));
    return dx * dx + dy * dy <= r * r;
  });
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let hit = 0;
    for (let s = 0; s < 16; s++) hit += inBar((px + (s % 4 + .5) / 4) * k, (py + ((s >> 2) + .5) / 4) * k);
    const o = py * (size * 3 + 1) + 1 + px * 3;
    [0x2b, 0x3a, 0xd2].forEach((c, i) => { raw[o + i] = Math.round(c + (255 - c) * hit / 16); });
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4); header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
for (const size of [180, 192, 512]) assets[`/icon-${size}.png`] = ['image/png', icon(size), 1];   // third element: body is base64
assets['/manifest.webmanifest'] = ['application/manifest+json', JSON.stringify({
  name: 'TechIn Bank · Sandbox', short_name: 'TechIn Bank', lang: 'vi', start_url: '/bank.html', scope: '/', display: 'standalone',
  background_color: '#eef1f7', theme_color: '#161b6b',
  icons: [192, 512].map(size => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' }))
})];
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
    const body = file[2] ? Uint8Array.from(atob(file[1]), c => c.charCodeAt(0)) : file[1];
    return new Response(request.method === 'HEAD' ? null : body,{headers:{
      'Content-Type':file[2] ? file[0] : file[0]+'; charset=utf-8','Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    }});
  }
};`;
await mkdir('dist/server', { recursive: true });
await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/server/index.js'});
await writeFile('dist/server/package.json', '{"type":"module"}\n');
