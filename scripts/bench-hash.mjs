import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { hashSecret, verifySecret, needsRehash } from '../api/v2/password.js';
for (const count of [100000, 600000]) {
  const env = { PBKDF2_ITERATIONS: count }, start = performance.now(), cpu = process.cpuUsage();
  const phc = await hashSecret('mat-khau-chi-de-do', env);
  const elapsed = performance.now() - start, usage = process.cpuUsage(cpu);
  assert.equal(await verifySecret('mat-khau-chi-de-do', phc), true);
  assert.equal(await verifySecret('sai', phc), false);
  assert.equal(needsRehash(phc, env), false);
  assert.equal(needsRehash(phc, {PBKDF2_ITERATIONS: count + 1}), true);
  console.log(`${count}: wall=${elapsed.toFixed(2)}ms CPU=${((usage.user+usage.system)/1000).toFixed(2)}ms; đúng/sai/rehash PASS`);
}
