import { AlertTriangle, Info } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { histogram, type DuelSummary, type Interval, type Rate } from "@/engine/analysis";
import type { BattleEvent } from "@/engine/types";
import type { DuelRun } from "@/engine/run";
import { Button } from "@/components/ui/button";
import { t, tx } from "@/i18n";

export const pct = (p: number, digits = 1) => `${(p * 100).toFixed(digits)}%`;
/** Interval bounds get extra precision near 0% / 100% so a tiny-but-nonzero bound never shows as "0.0%". */
const bound = (v: number) => (v > 0 && v < 0.01) || (v < 1 && v > 0.99) ? pct(v, 2) : pct(v);
export const ciText = (ci: Interval) => `${bound(ci.lo)}–${bound(ci.hi)}`;
export const SERIES = { a: "var(--chart-1)", b: "var(--chart-2)", draw: "var(--chart-3)" } as const;

export function IncompleteBanner({ run }: { run: Pick<DuelRun, "isComplete" | "completed" | "requested"> }) {
  if (run.isComplete) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-warning/60 bg-warning/10 p-3 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>
        <strong>{t("Incomplete run — cancelled.")}</strong> {t("Only {done} of {requested} battles finished. Every number below covers those {done} battles only.", { done: run.completed.toLocaleString(), requested: run.requested.toLocaleString() })}
      </span>
    </div>
  );
}

/** Stacked outcome bar: A wins | draws | B wins, 2px surface gaps, legend with text (never colour alone). */
export function OutcomeBar({ s, aName, bName }: { s: DuelSummary; aName: string; bName: string }) {
  const parts = [
    { key: "a", label: t("{aName} wins", { aName: aName }), rate: s.winA, color: SERIES.a },
    { key: "draw", label: t("Draws"), rate: s.draw, color: SERIES.draw },
    { key: "b", label: t("{bName} wins", { bName: bName }), rate: s.winB, color: SERIES.b },
  ];
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex h-6 w-full gap-[2px] overflow-hidden rounded-md" role="img" aria-label={parts.map((p) => `${p.label} ${pct(p.rate.p)}`).join(", ")}>
        {parts.map((p) =>
          p.rate.k > 0 ? <div key={p.key} title={t("{label}: {p} ({k} of {n})", { label: p.label, p: pct(p.rate.p), k: p.rate.k.toLocaleString(), n: p.rate.n.toLocaleString() })} style={{ flexGrow: p.rate.k, background: p.color }} className="min-w-[3px] first:rounded-l-md last:rounded-r-md" /> : null,
        )}
      </div>
      <figcaption>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {parts.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
              {p.label} <strong className="tabular-nums">{pct(p.rate.p)}</strong>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

export function RateTable({ s, aName, bName }: { s: DuelSummary; aName: string; bName: string }) {
  const rows: [string, Rate][] = [
    [t("{aName} win rate", { aName: aName }), s.winA],
    [t("{bName} win rate", { bName: bName }), s.winB],
    [t("Draw rate"), s.draw],
  ];
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{t("Win and draw rates with 95% Wilson intervals")}</caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1.5 text-left font-medium">{t("Metric")}</th>
          <th scope="col" className="py-1.5 text-right font-medium">{t("Rate")}</th>
          <th scope="col" className="py-1.5 text-right font-medium">{t("95% interval")}</th>
          <th scope="col" className="py-1.5 text-right font-medium">{t("Count / n")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, r]) => (
          <tr key={label} className="border-t border-border/60">
            <th scope="row" className="py-1.5 text-left font-normal">{label}</th>
            <td className="py-1.5 text-right font-semibold tabular-nums">{pct(r.p)}</td>
            <td className="py-1.5 text-right tabular-nums text-muted-foreground">{ciText(r.ci)}</td>
            <td className="py-1.5 text-right tabular-nums text-muted-foreground">
              {r.k.toLocaleString()} / {r.n.toLocaleString()}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StatGrid({ s, aName, bName }: { s: DuelSummary; aName: string; bName: string }) {
  const item = (label: string, value: string, hint?: string) => (
    <div className="rounded-md border border-border bg-background p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
  const reasons = Object.entries(s.drawReasons).filter(([, n]) => n > 0);
  return (
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {item(t("Mean duration"), `${s.meanDurationS.toFixed(1)} s`, t("median {medianDurationS} s", { medianDurationS: s.medianDurationS.toFixed(1) }))}
      {item(t("Battles (n)"), s.n.toLocaleString())}
      {item(t("{aName} · mean damage", { aName: aName }), s.meanDamageA.toFixed(0), t("DPS {dpsA}", { dpsA: s.dpsA.toFixed(1) }))}
      {item(t("{bName} · mean damage", { bName: bName }), s.meanDamageB.toFixed(0), t("DPS {dpsB}", { dpsB: s.dpsB.toFixed(1) }))}
      {reasons.length > 0 && (
        <div className="col-span-2 rounded-md border border-border bg-background p-3 lg:col-span-4">
          <dt className="text-xs text-muted-foreground">{t("Draw reasons")}</dt>
          <dd className="mt-0.5 text-sm">
            {reasons.map(([r, n]) => `${r === "simultaneousDeath" ? t("Simultaneous death") : r === "maxBattleTime" ? t("Hit max battle time") : t("Hit max events")}: ${n.toLocaleString()}`).join(" · ")}
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Single-series histogram (no legend box; the title names it) with a table view. */
export function Histogram({ title, values, unit, color = SERIES.a, format = (v: number) => v.toFixed(1) }: { title: string; values: number[]; unit: string; color?: string; format?: (v: number) => string }) {
  const [asTable, setAsTable] = useState(false);
  const bins = useMemo(() => histogram(values, 20).map((b) => ({ ...b, label: `${format(b.from)}–${format(b.to)}` })), [values, format]);
  if (values.length === 0) return null;
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <figcaption className="text-sm font-semibold">{title}</figcaption>
        <Button variant="ghost" size="xs" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
          {asTable ? t("Show chart") : t("Show table")}
        </Button>
      </div>
      {asTable ? (
        <div className="max-h-56 overflow-auto rounded-md border border-border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground">
              <tr>
                <th scope="col" className="px-2 py-1 text-left font-medium">{t("Range ({unit})", { unit })}</th>
                <th scope="col" className="px-2 py-1 text-right font-medium">{t("Battles")}</th>
              </tr>
            </thead>
            <tbody>
              {bins.map((b) => (
                <tr key={b.label} className="border-t border-border/60">
                  <td className="px-2 py-1 tabular-nums">{b.label}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{b.count.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-48" role="img" aria-label={t("{title}: histogram of {count} battles. Use \"Show table\" for values.", { title: title, count: values.length })}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bins} margin={{ top: 4, right: 4, bottom: 4, left: -16 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} tickLine={false} axisLine={{ stroke: "var(--chart-grid)" }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)", fontSize: 12 }}
                labelFormatter={(l) => `${l} ${unit}`}
                formatter={(v) => [t("{v} battles", { v: Number(v).toLocaleString() }), t("Count")]}
              />
              <Bar dataKey="count" fill={color} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}

export function EventLog({ events, names }: { events: BattleEvent[]; names: [string[], string[]] }) {
  return (
    <div className="max-h-80 overflow-auto rounded-md border border-border">
      <table className="w-full text-xs">
        <caption className="sr-only">{t("Battle event log")}</caption>
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr>
            {[t("Time"), t("Actor"), t("Action"), t("Target"), t("Damage"), t("Target HP after")].map((h, i) => (
              <th key={h} scope="col" className={`px-2 py-1.5 font-medium ${i >= 4 ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.map((e, i) => (
            <tr key={i} className="border-t border-border/60">
              <td className="px-2 py-1 tabular-nums">{(e.t / 1000).toFixed(3)}s</td>
              <td className="px-2 py-1">{names[e.team][e.actor]}</td>
              <td className="px-2 py-1">
                {tx(e.actionName)}
                {e.crit && <span className="ml-1 rounded bg-warning/15 px-1 text-[10px] font-semibold text-warning">{t("CRIT")}</span>}
                {e.armorBreak && (
                  <span className="ml-1 rounded bg-brand/15 px-1 text-[10px] font-semibold text-brand-text">
                    −{e.armorBreak.amount} {t("DEF")} {(e.armorBreak.durationMs / 1000).toFixed(1)}s
                  </span>
                )}
              </td>
              <td className="px-2 py-1">{names[e.targetTeam][e.target]}</td>
              <td className="px-2 py-1 text-right tabular-nums">{e.damage.toFixed(1)}</td>
              <td className="px-2 py-1 text-right tabular-nums">{e.targetHpAfter <= 0 ? <span className="text-destructive">{e.targetHpAfter.toFixed(1)} {t("· defeated")}</span> : e.targetHpAfter.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MetricsHelp({ children }: { children?: ReactNode }) {
  return (
    <details className="rounded-md border border-border bg-background p-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-1.5 font-medium">
        <Info className="size-4 text-brand" aria-hidden /> {t("How these numbers are calculated")}
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        <li><strong className="text-foreground">n</strong> {t("= completed battles. Every rate uses n as the denominator, and draws count in n — so A win + B win + draw = 100%.")}</li>
        <li><strong className="text-foreground">{t("95% interval")}</strong> {t("= Wilson score interval: with this many battles, the true rate is very likely inside it. Fewer battles → wider interval.")}</li>
        <li><strong className="text-foreground">{t("Mean duration")}</strong> {t("= average battle length in simulated seconds.")}</li>
        <li><strong className="text-foreground">{t("Mean damage")}</strong> {t("= average total damage a side deals per battle (including overkill on the final hit).")}</li>
        <li><strong className="text-foreground">{t("DPS")}</strong> {t("= total damage across all battles ÷ total battle time (ratio of sums).")}</li>
        <li>{t("Each battle uses a seed derived from the master seed and its index, so the same seed and inputs always reproduce the same results, and any battle can be replayed alone.")}</li>
        {children}
      </ul>
    </details>
  );
}
