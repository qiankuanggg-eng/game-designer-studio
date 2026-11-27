import type { BalanceTargets, Id, Range } from "@/domain/types";
import type { DuelSummary } from "./analysis";

/**
 * Rule-based balance hints. Every hint names the metric and the evidence it is
 * based on, and nothing is judged against an assumed 50% — only against
 * targets the designer set. A hint is decisive only when the whole 95%
 * interval is on one side of the target; otherwise it says "inconclusive".
 */

export type HintLevel = "ok" | "warn" | "info";

export interface Hint {
  level: HintLevel;
  metric: string;
  message: string;
  /** The evidence: which number(s) the hint is based on. */
  basis: string;
}

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const range = (r: Range) => `${pct(r.min)}–${pct(r.max)}`;

export function winRateTarget(t: BalanceTargets, aId: Id, bId: Id): { range: Range; source: "matchup" | "project" } | null {
  const m = t.matchups.find((x) => x.aId === aId && x.bId === bId);
  if (m) return { range: m.winRate, source: "matchup" };
  return t.winRate ? { range: t.winRate, source: "project" } : null;
}

export function evaluateBalance(
  s: DuelSummary,
  targets: BalanceTargets,
  ctx: { aId: Id; bId: Id; aName: string; isComplete: boolean },
): Hint[] {
  const hints: Hint[] = [];
  if (!ctx.isComplete)
    hints.push({ level: "info", metric: "Sample", message: "This run was cancelled, so the hints below use fewer battles than requested.", basis: `n = ${s.n}` });

  const wr = winRateTarget(targets, ctx.aId, ctx.bId);
  if (!wr) {
    hints.push({
      level: "info",
      metric: `${ctx.aName} win rate`,
      message: "No win-rate target is set for this matchup, so there is nothing to judge it against. Set a project default or a target for this matchup.",
      basis: "No target (50% is not assumed to be optimal)",
    });
  } else {
    const { lo, hi } = s.winA.ci;
    const src = wr.source === "matchup" ? "matchup target" : "project default target";
    const basis = `${ctx.aName} win rate ${pct(s.winA.p)}, 95% interval ${pct(lo)}–${pct(hi)}, n = ${s.n}; ${src} ${range(wr.range)}`;
    if (lo > wr.range.max)
      hints.push({ level: "warn", metric: `${ctx.aName} win rate`, message: `Above target: even the low end of the interval exceeds ${pct(wr.range.max)}. Consider weakening side A or strengthening side B.`, basis });
    else if (hi < wr.range.min)
      hints.push({ level: "warn", metric: `${ctx.aName} win rate`, message: `Below target: even the high end of the interval is under ${pct(wr.range.min)}. Consider strengthening side A or weakening side B.`, basis });
    else if (lo >= wr.range.min && hi <= wr.range.max)
      hints.push({ level: "ok", metric: `${ctx.aName} win rate`, message: "Within target: the whole 95% interval is inside the target range.", basis });
    else
      hints.push({ level: "info", metric: `${ctx.aName} win rate`, message: "Inconclusive: the interval crosses a target boundary. Run more battles to narrow it.", basis });
  }

  if (targets.maxDrawRate !== null) {
    const basis = `Draw rate ${pct(s.draw.p)}, 95% interval ${pct(s.draw.ci.lo)}–${pct(s.draw.ci.hi)}; max ${pct(targets.maxDrawRate)}`;
    if (s.draw.ci.lo > targets.maxDrawRate) {
      const top = Object.entries(s.drawReasons).sort((a, b) => b[1] - a[1])[0];
      hints.push({ level: "warn", metric: "Draw rate", message: `Too many draws${top && top[1] > 0 ? ` (mostly ${top[0]})` : ""}. Check max battle time / events, or damage too low to finish fights.`, basis });
    } else if (s.draw.ci.hi <= targets.maxDrawRate) hints.push({ level: "ok", metric: "Draw rate", message: "Within the maximum.", basis });
    else hints.push({ level: "info", metric: "Draw rate", message: "Inconclusive: the interval crosses the maximum.", basis });
  }

  if (targets.durationS) {
    const basis = `Mean duration ${s.meanDurationS.toFixed(1)} s; target ${targets.durationS.min}–${targets.durationS.max} s`;
    if (s.meanDurationS > targets.durationS.max) hints.push({ level: "warn", metric: "Battle duration", message: "Fights last longer than the target on average.", basis });
    else if (s.meanDurationS < targets.durationS.min) hints.push({ level: "warn", metric: "Battle duration", message: "Fights end faster than the target on average.", basis });
    else hints.push({ level: "ok", metric: "Battle duration", message: "Mean duration is within target.", basis });
  }
  return hints;
}
