/** Small deterministic PRNG for repeatable synthetic evaluation runs. */
export function createRng(seed) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new TypeError('Seed must be an unsigned 32-bit integer.');
  }
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function deriveSeed(seed, ...parts) {
  let value = seed >>> 0;
  for (const part of parts) {
    const text = String(part);
    for (let index = 0; index < text.length; index++) {
      value = Math.imul(value ^ text.charCodeAt(index), 16777619) >>> 0;
    }
    value = Math.imul(value ^ 0x9e3779b9, 2246822519) >>> 0;
  }
  return value >>> 0;
}

export function integer(rng, low, high) {
  if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || high < low) {
    throw new RangeError('Invalid integer range.');
  }
  return low + Math.floor(rng() * (high - low + 1));
}

export function choose(rng, values) {
  if (!Array.isArray(values) || values.length === 0) throw new TypeError('Cannot choose from an empty list.');
  return values[Math.floor(rng() * values.length)];
}

export function shuffle(rng, values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(rng() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
