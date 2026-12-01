import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useMemo } from "react";
import { compareRates, summarizeDuel } from "@/engine/analysis";
import { runLabel, type DuelRun } from "@/engine/run";
import { ciText, pct } from "./results";
import { t } from "@/i18n";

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
  const signed = (d: number) => t("{v}{v2} pts", { v: d > 0 ? "+" : d < 0 ? "−" : "±", v2: Math.abs(d * 100).toFixed(1) });

  const rows = [
    { label: t("{aName} win rate", { aName: x.config.aName }), a: `${pct(sx.winA.p)} (${ciText(sx.winA.ci)})`, b: `${pct(sy.winA.p)} (${ciText(sy.winA.ci)})`, d: signed(win.diff), overlap: win.overlap },
    { label: t("Draw rate"), a: `${pct(sx.draw.p)} (${ciText(sx.draw.ci)})`, b: `${pct(sy.draw.p)} (${ciText(sy.draw.ci)})`, d: signed(draw.diff), overlap: draw.overlap },
    { label: t("Mean duration"), a: `${sx.meanDurationS.toFixed(1)} s`, b: `${sy.meanDurationS.toFixed(1)} s`, d: `${(sy.meanDurationS - sx.meanDurationS).toFixed(1)} s`, overlap: null },
    { label: t("{aName} DPS", { aName: x.config.aName }), a: sx.dpsA.toFixed(1), b: sy.dpsA.toFixed(1), d: (sy.dpsA - sx.dpsA).toFixed(1), overlap: null },
    { label: t("{bName} DPS", { bName: x.config.bName }), a: sx.dpsB.toFixed(1), b: sy.dpsB.toFixed(1), d: (sy.dpsB - sx.dpsB).toFixed(1), overlap: null },
  ];

  return (
    <section aria-label={t("Comparison")} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      {!sameMatchup && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("These runs are different matchups; the comparison may not be meaningful.")}
        </p>
      )}
      {!sameEngine && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("Engine versions differ ({a} vs {b}); battle rules may have changed between them.", { a: x.engineVersion, b: y.engineVersion })}
        </p>
      )}
      {(!x.isComplete || !y.isComplete) && (
        <p className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {t("At least one run is incomplete (cancelled); its numbers cover fewer battles.")}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{t("Comparison of two runs with 95% Wilson intervals")}</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1.5 pr-3 text-left font-medium">{t("Metric")}</th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                {xTitle ?? t("Run 1")}
                <span className="block text-xs font-normal">{runLabel(x)} · n {sx.n.toLocaleString()} {t("· seed")} {x.config.masterSeed}</span>
              </th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">
                {yTitle ?? t("Run 2")}
                <span className="block text-xs font-normal">{runLabel(y)} · n {sy.n.toLocaleString()} {t("· seed")} {y.config.masterSeed}</span>
              </th>
              <th scope="col" className="py-1.5 pr-3 text-right font-medium">{t("Change")}</th>
              <th scope="col" className="py-1.5 text-left font-medium">{t("Significance")}</th>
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
                      <Info className="size-3.5" aria-hidden /> {t("Intervals overlap — difference may not be significant")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-success">
                      <CheckCircle2 className="size-3.5" aria-hidden /> {t("Intervals don't overlap — difference is likely real")}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        
        {t("Significance compares the 95% Wilson intervals. Overlap is a conservative test: a real but small difference can still overlap; run more battles to separate them. Using the same master seed for both runs reduces noise from random rolls.")}
      </p>
    </section>
  );
}
