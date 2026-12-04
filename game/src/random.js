// random.js — one small seeded generator so the same seed always builds
// the same sector, the same belt and the same screenshot frames.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rangeRandom(rng, low, high) {
  return low + rng() * (high - low);
}

export function intRandom(rng, low, high) {
  return Math.floor(rangeRandom(rng, low, high + 1));
}

export function pickRandom(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
