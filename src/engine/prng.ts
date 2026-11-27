/**
 * Deterministic PRNG. mulberry32: 32-bit state, fast, good enough for game
 * simulation (not cryptographic). Every battle gets its own seed derived from
 * the master seed and the battle index, so any single battle can be replayed
 * without re-running the ones before it.
 */

export type Rng = () => number;

/** Returns floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** splitmix32-style finalizer: mixes (master, index) into a well-distributed 32-bit seed. */
export function deriveSeed(masterSeed: number, index: number): number {
  let z = (masterSeed >>> 0) ^ Math.imul(index + 1, 0x9e3779b9);
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  return (z ^ (z >>> 16)) >>> 0;
}

export function normalizeSeed(seed: number): number {
  return Number.isFinite(seed) ? Math.trunc(Math.abs(seed)) >>> 0 : 0;
}

export function randomMasterSeed(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0]!;
}
