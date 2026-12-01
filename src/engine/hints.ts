import type { BalanceTargets, Id, Range } from "@/domain/types";
import { format, msg, type Lang, type Msg } from "@/i18n/core";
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
  metric: Msg;
  message: Msg;
  /** The evidence: which number(s) the hint is based on. */
  basis: Msg;
}

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const range = (r: Range) => `${pct(r.min)}–${pct(r.max)}`;

/** English rendering (tests, exports). The UI renders the descriptors in the current language. */
export const hintText = (h: Hint, lang: Lang = "en") => ({ metric: format(h.metric, lang), message: format(h.message, lang), basis: format(h.basis, lang) });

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
  const winMetric = msg("{name} win rate", { name: ctx.aName });
  if (!ctx.isComplete)
    hints.push({ level: "info", metric: msg("Sample"), message: msg("This run was cancelled, so the hints below use fewer battles than requested."), basis: msg("n = {n}", { n: s.n }) });

  const wr = winRateTarget(targets, ctx.aId, ctx.bId);
  if (!wr) {
    hints.push({
      level: "info",
      metric: winMetric,
      message: msg("No win-rate target is set for this matchup, so there is nothing to judge it against. Set a project default or a target for this matchup."),
      basis: msg("No target (50% is not assumed to be optimal)"),
    });
  } else {
    const { lo, hi } = s.winA.ci;
    const basis = msg("{name} win rate {p}, 95% interval {lo}–{hi}, n = {n}; {source} {range}", {
      name: ctx.aName,
      p: pct(s.winA.p),
      lo: pct(lo),
      hi: pct(hi),
      n: s.n,
      source: msg(wr.source === "matchup" ? "matchup target" : "project default target"),
      range: range(wr.range),
    });
    if (lo > wr.range.max)
      hints.push({ level: "warn", metric: winMetric, message: msg("Above target: even the low end of the interval exceeds {max}. Consider weakening side A or strengthening side B.", { max: pct(wr.range.max) }), basis });
    else if (hi < wr.range.min)
      hints.push({ level: "warn", metric: winMetric, message: msg("Below target: even the high end of the interval is under {min}. Consider strengthening side A or weakening side B.", { min: pct(wr.range.min) }), basis });
    else if (lo >= wr.range.min && hi <= wr.range.max)
      hints.push({ level: "ok", metric: winMetric, message: msg("Within target: the whole 95% interval is inside the target range."), basis });
    else hints.push({ level: "info", metric: winMetric, message: msg("Inconclusive: the interval crosses a target boundary. Run more battles to narrow it."), basis });
  }

  if (targets.maxDrawRate !== null) {
    const basis = msg("Draw rate {p}, 95% interval {lo}–{hi}; max {max}", { p: pct(s.draw.p), lo: pct(s.draw.ci.lo), hi: pct(s.draw.ci.hi), max: pct(targets.maxDrawRate) });
    if (s.draw.ci.lo > targets.maxDrawRate) {
      const top = Object.entries(s.drawReasons).sort((a, b) => b[1] - a[1])[0];
      hints.push({
        level: "warn",
        metric: msg("Draw rate"),
        message: top && top[1] > 0
          ? msg("Too many draws (mostly {reason}). Check max battle time / events, or damage too low to finish fights.", { reason: top[0] })
          : msg("Too many draws. Check max battle time / events, or damage too low to finish fights."),
        basis,
      });
    } else if (s.draw.ci.hi <= targets.maxDrawRate) hints.push({ level: "ok", metric: msg("Draw rate"), message: msg("Within the maximum."), basis });
    else hints.push({ level: "info", metric: msg("Draw rate"), message: msg("Inconclusive: the interval crosses the maximum."), basis });
  }

  if (targets.durationS) {
    const basis = msg("Mean duration {mean} s; target {min}–{max} s", { mean: s.meanDurationS.toFixed(1), min: targets.durationS.min, max: targets.durationS.max });
    if (s.meanDurationS > targets.durationS.max) hints.push({ level: "warn", metric: msg("Battle duration"), message: msg("Fights last longer than the target on average."), basis });
    else if (s.meanDurationS < targets.durationS.min) hints.push({ level: "warn", metric: msg("Battle duration"), message: msg("Fights end faster than the target on average."), basis });
    else hints.push({ level: "ok", metric: msg("Battle duration"), message: msg("Mean duration is within target."), basis });
  }
  return hints;
}
