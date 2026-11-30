import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import model from '../../risk/model.js';
import { assess } from '../../risk/index.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
assert.deepEqual(JSON.parse(read('../app/src/main/assets/reference.json')), model);
const schema = JSON.parse(read('../../contracts/android-journey-v1.json'));
const ids = [...read('../app/src/main/res/values/ids.xml').matchAll(/name="(\w+)"/g)].map(m => m[1]);
const src = read('../app/src/main/java/vn/nhipan/trial/WalletActivity.java');
for (const id of ids) assert.ok(src.includes('R.id.' + id), id);
for (const step of schema.steps) {
  for (const id of [step.next, step.input, ...(step.optional || [])].filter(Boolean)) assert.ok(ids.includes(id),id);
}
const data = [model.sampleCount, model.k, model.threshold, ...model.scale, ...model.references.flat()];
let cases = 0;
for (const ms of [0,500,17000,40000,180000])
  for (const edits of [0,1,5])
    for (const hidden of [0,1,3])
      for (const away of [0,15000,240000]) {
        const row = [ms, edits, hidden, away];
        const features = Object.fromEntries(model.featureNames.map((name,i) => [name,row[i]]));
        const ref = assess({newPayee:true,amountBand:'medium'},features);
        const withPauses = assess({newPayee:true,amountBand:'medium'}, {
          ...features,
          phase: { amountVisibleMs: 15000, amountPauseCount: 2, reviewVisibleMs: ms, reviewPauseCount: 1 }
        });
        assert.deepEqual(withPauses, ref, 'Web-only timing observations must not alter the APK decision');
        data.push(...row,ref.action==='verify'); cases++;
      }
const dir = mkdtempSync(join(tmpdir(),'nhipan-java-check-'));
const root = new URL('../../', import.meta.url);
function run(exe,args,input) {
  const r = spawnSync(exe,args,{cwd:root,input,encoding:'utf8'});
  if (r.error || r.status !== 0) throw new Error(r.error?.message || r.stderr);
  if (r.stdout) console.log(r.stdout.trim());
}
try {
  run('javac',['-encoding','UTF-8','-d',dir,'android/app/src/main/java/vn/nhipan/trial/Journey.java','android/qa/JourneyCheck.java']);
  run('java',['-cp',dir,'vn.nhipan.trial.JourneyCheck'],data.join(' '));
  console.log('PASS: shared artifact, UI contract and '+cases+' native/web k-NN comparisons.');
} finally { rmSync(dir,{recursive:true,force:true}); }
