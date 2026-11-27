import type { DuelBattles } from "./duel";
import type { DrawReason } from "./types";

/**
 * Statistics for a batch of battles. Definitions (shown on the Analytics page):
 *  - n = completed battles. Every rate uses n as its denominator; draws count in n.
 *  - Win rate A = A wins / n; win rate B = B wins / n; draw rate = draws / n.
 *  - 95% interval: Wilson score interval for a binomial proportion.
 *  - Mean duration = average battle length in seconds over all n battles.
 *  - Mean damage = average total damage dealt per battle by each side.
 *  - DPS = total damage dealt across all battles / total battle time (ratio of sums).
 */

export interface Interval {
  lo: number;
  hi: number;
}

/** Wilson score interval. k successes out of n. Returns [0,0]-ish width for n=0 as {0,1}. */
export function wilson(k: number, n: number, z = 1.959963984540054): Interval {
  if (n <= 0) return { lo: 0, hi: 1 };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { lo: Math.max(0, center - half), hi: Math.min(1, center + half) };
}

export const intervalsOverlap = (a: Interval, b: Interval) => a.lo <= b.hi && b.lo <= a.hi;

export interface Rate {
  k: number;
  n: number;
  p: number;
  ci: Interval;
}

const rate = (k: number, n: number): Rate => ({ k, n, p: n > 0 ? k / n : 0, ci: wilson(k, n) });

export interface DuelSummary {
  n: number;
  winA: Rate;
  winB: Rate;
  draw: Rate;
  drawReasons: Record<DrawReason, number>;
  meanDurationS: number;
  medianDurationS: number;
  meanDamageA: number;
  meanDamageB: number;
  dpsA: number;
  dpsB: number;
}

export function summarizeDuel(b: DuelBattles): DuelSummary {
  const n = b.outcome.length;
  let a = 0;
  let bw = 0;
  let d = 0;
  const reasons: Record<DrawReason, number> = { simultaneousDeath: 0, maxBattleTime: 0, maxEvents: 0 };
  let dur = 0;
  let dmgA = 0;
  let dmgB = 0;
  for (let i = 0; i < n; i++) {
    const o = b.outcome[i];
    if (o === 0) a++;
    else if (o === 1) bw++;
    else {
      d++;
      const r = b.drawReason[i];
      if (r) reasons[r]++;
    }
    dur += b.durationMs[i]!;
    dmgA += b.damageA[i]!;
    dmgB += b.damageB[i]!;
  }
  const totalS = dur / 1000;
  return {
    n,
    winA: rate(a, n),
    winB: rate(bw, n),
    draw: rate(d, n),
    drawReasons: reasons,
    meanDurationS: n ? totalS / n : 0,
    medianDurationS: n ? quantile(b.durationMs, 0.5) / 1000 : 0,
    meanDamageA: n ? dmgA / n : 0,
    meanDamageB: n ? dmgB / n : 0,
    dpsA: totalS > 0 ? dmgA / totalS : 0,
    dpsB: totalS > 0 ? dmgB / totalS : 0,
  };
}

export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((x, y) => x - y);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

export interface Bin {
  from: number;
  to: number;
  count: number;
}

/** Equal-width histogram. */
export function histogram(values: readonly number[], bins = 20): Bin[] {
  if (values.length === 0) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === max) return [{ from: min, to: max, count: values.length }];
  const width = (max - min) / bins;
  const out: Bin[] = Array.from({ length: bins }, (_, i) => ({ from: min + i * width, to: min + (i + 1) * width, count: 0 }));
  for (const v of values) out[Math.min(bins - 1, Math.floor((v - min) / width))]!.count++;
  return out;
}

/** Compares two win rates. "Not significant" when the 95% intervals overlap (conservative, explained in the UI). */
export function compareRates(x: Rate, y: Rate): { diff: number; overlap: boolean } {
  return { diff: y.p - x.p, overlap: intervalsOverlap(x.ci, y.ci) };
}
