// Offline only. Runtime imports never reach this module.
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fitReference } from './fit-core.js';
import { referenceRows } from './model.js';

const destination = process.argv[2];
if (!destination || !destination.endsWith('.js')) {
  throw new Error('Usage: node --experimental-default-type=module risk/fit.mjs <output.js>');
}
const fitted = fitReference(referenceRows, 'illustrative-synthetic-v1');
const canonical = JSON.stringify(fitted);
const sha256 = createHash('sha256').update(canonical).digest('hex');
const content = `// Computed illustrative reference artifact; zero research participants.\n// Canonical JSON SHA-256: ${sha256}\nexport default ${JSON.stringify(fitted, null, 2)};\n`;
const protectedPaths = ['index.js', 'model.js', 'fit-core.js'].map(name => fileURLToPath(new URL(name, import.meta.url)));
const { resolve } = await import('node:path');
if (protectedPaths.includes(resolve(destination))) throw new Error('Choose a separate output path');
await writeFile(destination, content, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({ output: destination, sha256, modelVersion: fitted.modelVersion,
  referenceRows: fitted.sampleCount, realSamples: 0, participants: 0, threshold: fitted.threshold }, null, 2));
