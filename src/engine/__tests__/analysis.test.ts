import { describe, expect, it } from "vitest";
import { compareRates, histogram, intervalsOverlap, quantile, summarizeDuel, wilson } from "../analysis";
import type { DuelBattles } from "../duel";

const close = (a: number, b: number, eps = 1e-4) => Math.abs(a - b) < eps;

describe("Wilson interval", () => {
  it("matches reference values", () => {
    // Reference: Wilson 95% for 50/100 = [0.4038, 0.5962]; 0/10 = [0, 0.2775]; 10/10 = [0.7225, 1].
    const a = wilson(50, 100);
    expect(close(a.lo, 0.4038) && close(a.hi, 0.5962)).toBe(true);
    const b = wilson(0, 10);
    expect(b.lo).toBe(0);
    expect(close(b.hi, 0.2775)).toBe(true);
    const c = wilson(10, 10);
    expect(close(c.lo, 0.7225)).toBe(true);
    expect(close(c.hi, 1)).toBe(true);
  });
  it("narrows with sample size", () => {
    const small = wilson(60, 100);
    const big = wilson(6000, 10000);
    expect(big.hi - big.lo < small.hi - small.lo).toBe(true);
  });
  it("n = 0 is the full [0, 1] range (no information)", () => {
    expect(wilson(0, 0)).toEqual({ lo: 0, hi: 1 });
  });
});

describe("duel summary denominators", () => {
  const battles: DuelBattles = {
    outcome: [0, 0, 1, 2, 2],
    durationMs: [1000, 2000, 3000, 4000, 10000],
    damageA: [10, 20, 30, 40, 50],
    damageB: [5, 5, 5, 5, 5],
    drawReason: ["", "", "", "simultaneousDeath", "maxBattleTime"],
  };
  const s = summarizeDuel(battles);

  it("uses completed battles (draws included) as the denominator for every rate", () => {
    expect(s.n).toBe(5);
    expect(s.winA).toMatchObject({ k: 2, n: 5, p: 0.4 });
    expect(s.winB).toMatchObject({ k: 1, n: 5, p: 0.2 });
    expect(s.draw).toMatchObject({ k: 2, n: 5, p: 0.4 });
    expect(s.winA.p + s.winB.p + s.draw.p).toBe(1);
    expect(s.drawReasons).toEqual({ simultaneousDeath: 1, maxBattleTime: 1, maxEvents: 0 });
  });

  it("computes duration, damage and DPS as documented", () => {
    expect(s.meanDurationS).toBe(4);
    expect(s.medianDurationS).toBe(3);
    expect(s.meanDamageA).toBe(30);
    expect(s.dpsA).toBe(150 / 20);
    expect(s.dpsB).toBe(25 / 20);
  });

  it("empty batch is all zeros, not NaN", () => {
    const e = summarizeDuel({ outcome: [], durationMs: [], damageA: [], damageB: [], drawReason: [] });
    expect([e.meanDurationS, e.dpsA, e.winA.p]).toEqual([0, 0, 0]);
  });
});

describe("distributions and comparison", () => {
  it("quantile and histogram", () => {
    expect(quantile([5, 1, 3], 0.5)).toBe(3);
    const h = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
    expect(h).toHaveLength(5);
    expect(h.reduce((n, b) => n + b.count, 0)).toBe(11);
    expect(histogram([4, 4, 4])).toEqual([{ from: 4, to: 4, count: 3 }]);
  });
  it("flags overlapping intervals as possibly not significant", () => {
    const r = (k: number, n: number) => ({ k, n, p: k / n, ci: wilson(k, n) });
    expect(compareRates(r(52, 100), r(55, 100)).overlap).toBe(true);
    expect(compareRates(r(5000, 10000), r(5600, 10000)).overlap).toBe(false);
    expect(intervalsOverlap({ lo: 0, hi: 0.4 }, { lo: 0.41, hi: 1 })).toBe(false);
  });
});
