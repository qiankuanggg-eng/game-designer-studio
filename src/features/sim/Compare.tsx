import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useMemo } from "react";
import { compareRates, summarizeDuel } from "@/engine/analysis";
import { runLabel, type DuelRun } from "@/engine/run";
import { ciText, pct } from "./results";

/**
 * Side-by-side comparison of two runs (e.g. two versions with the same seed).
 * Significance wording is deliberately conservative: overlapping 95% intervals
 * → "difference may not be significant".
 */
export function CompareRuns({ x, y, xTitle, yTitle }: { x: DuelRun; y: DuelRun; xTitle?: string; yTitle?: string }) {
  const sx = useMemo(() => summarizeDuel(x.battles), [x]);
  const sy = useMemo(() => summarizeDuel(y.battles), [y]);
  const win = compareRates(sx.winA, sy.winA);
  const draw = compareRates(sx.draw, sy.draw);
  const sameMatchup = x.config.aName === y.config.aName && x.config.bName === y.config.bName;
  const sameEngine = x.engineVersion === y.engineVersion;
  const signed = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d * 100).toFixed(1)} pts`;

  const rows = [
    { label: `${x.config.aName} win rate`, a: `${pct(sx.winA.p)} (${ciText(sx.winA.ci)})`, b: `${pct(sy.winA.p)} (${ciText(sy.winA.ci)})`, d: signed(win.diff), overlap: win.overlap },
    { label: "Draw rate", a: `${pct(sx.draw.p)} (${ciText(sx.draw.ci)})`, b: `${pct(sy.draw.p)} (${ciText(sy.draw.ci)})`, d: signed(draw.diff), overlap: draw.overlap },
    { label: "Mean duration", a: `${sx.meanDurationS.toFixed(1)} s`, b: `${sy.meanDurationS.toFixed(1)} s`, d: `${(sy.meanDurationS - sx.meanDurationS).toFixed(1)} s`, overlap: null },
    { label: `${x.config.aName} DPS`, a: sx.dpsA.toFixed(1), b: sy.dpsA.toFixed(1), d: (sy.dpsA - sx.dpsA).toFixed(1), overlap: null },
    { label: `${x.config.bName} DPS`, a: sx.dpsB.toFixed(1), b: sy.dpsB.toFixed(1), d: (sy.dpsB - sx.dpsB).toFixed(1), overlap: null },
  ];

  return (
    <section aria-label="Comparison" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      {!sameMatchup && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> These runs are different matchups; the comparison may not be meaningful.
        </p>
      )}
      {!sameEngine && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> Engine versions differ ({x.engineVersion} vs {y.engineVersion}); battle rules may have changed between them.
        </p>
      )}
      {(!x.isComplete || !y.isComplete) && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> At least one run is incomplete (cancelled); its numbers cover fewer battles.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Comparison of two runs with 95% Wilson intervals</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1.5 pr-3 text-left font-medium">Metric</th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                {xTitle ?? "Run 1"}
                <span className="block text-xs font-normal">{runLabel(x)} · n {sx.n.toLocaleString()} · seed {x.config.masterSeed}</span>
              </th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                {yTitle ?? "Run 2"}
                <span className="block text-xs font-normal">{runLabel(y)} · n {sy.n.toLocaleString()} · seed {y.config.masterSeed}</span>
              </th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">Change</th>
              <th scope="col" className="py-1.5 text-left font-medium">Significance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-border/60">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">{r.label}</th>
                <td className="py-1.5 pr-3 text-right tabular-nums">{r.a}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{r.b}</td>
                <td className="py-1.5 pr-3 text-right font-medium tabular-nums">{r.d}</td>
                <td className="py-1.5 text-left text-xs">
                  {r.overlap === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : r.overlap ? (
                    <span className="inline-flex items-center gap-1 text-warning">
                      <Info className="size-3.5" aria-hidden /> Intervals overlap — difference may not be significant
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-success">
                      <CheckCircle2 className="size-3.5" aria-hidden /> Intervals don't overlap — difference is likely real
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Significance compares the 95% Wilson intervals. Overlap is a conservative test: a real but small difference can still overlap; run more battles to separate them.
        Using the same master seed for both runs reduces noise from random rolls.
      </p>
    </section>
  );
}
