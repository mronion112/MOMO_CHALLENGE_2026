const enc = new TextEncoder();
const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
const bytes = value => Uint8Array.from(value.match(/../g), n => parseInt(n, 16));
export function iterations(env = {}) {
  const n = Number(env.PBKDF2_ITERATIONS ?? 100000);
  if (!Number.isSafeInteger(n) || n < 1 || n > 10000000) throw new Error('Invalid PBKDF2_ITERATIONS');
  return n;
}
async function derive(secret, salt, count) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: count }, key, 256));
}
function parse(phc) {
  const m = typeof phc === 'string' && phc.match(/^\$pbkdf2-sha256\$v=1\$i=([1-9][0-9]*)\$([a-f0-9]{32})\$([a-f0-9]{64})$/);
  if (!m || Number(m[1]) > 10000000) return null;
  return { count: Number(m[1]), salt: bytes(m[2]), digest: bytes(m[3]) };
}
export function constantEqual(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}
export async function hashSecret(secret, env = {}) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), count = iterations(env);
  return `$pbkdf2-sha256$v=1$i=${count}$${hex(salt)}$${hex(await derive(secret, salt, count))}`;
}
export async function verifySecret(secret, phc) {
  const p = parse(phc);
  return !!p && constantEqual(await derive(secret, p.salt, p.count), p.digest);
}
export function needsRehash(phc, env = {}) { return parse(phc)?.count !== iterations(env); }
export async function dummyVerify(secret, env = {}) {
  await derive(secret, new Uint8Array(16), iterations(env));
  return false;
}
// Two derivations and the same total work for both absent usernames and hashes
// from an older configuration. The login handler supplies the DB-wide maximum.
export async function verifyLoginSecret(secret, phc, workCount) {
  const p = parse(phc), count = p?.count ?? workCount;
  const digest = await derive(secret,p?.salt ?? new Uint8Array(16),count);
  await derive(secret,new Uint8Array(16),Math.max(1,workCount-count+1));
  return constantEqual(digest,p?.digest ?? new Uint8Array(32)) && !!p;
}
