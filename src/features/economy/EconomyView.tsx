import { Coins, Info } from "lucide-react";
import { useMemo, useState } from "react";
import { navigate, routeHref } from "@/app/router";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { affordability, summarizeEncounter } from "@/engine/encounter";
import { isEncounterRun } from "@/engine/run";
import { useAppStore, useProject } from "@/store/context";
import { modsSummary } from "../equipment/EquipmentView";
import { ciText, Histogram, IncompleteBanner, pct } from "../sim/results";
import { t } from "@/i18n";

/**
 * Economy loop: gold comes from clearing encounter waves (sources) and is
 * spent on items (sinks). Everything here is computed from a saved encounter
 * run's per-run gold — no assumed numbers.
 */
export function EconomyView() {
  const project = useProject();
  const allRuns = useAppStore((s) => s.runs);
  const runs = useMemo(() => allRuns.filter(isEncounterRun), [allRuns]);
  const [runId, setRunId] = useState<string | null>(null);
  const run = runs.find((r) => r.id === runId) ?? runs[0];
  const s = useMemo(() => (run ? summarizeEncounter(run.batch, run.inputs.waves) : null), [run]);

  if (!run || !s)
    return (
      <div className="h-full overflow-y-auto">
        <PageHeader title={t("Economy")} description={t("Gold sources (wave rewards) vs sinks (item costs), from simulated encounter runs.")} />
        <div className="p-6">
          <EmptyState icon={Coins} title={t("No encounter runs yet")} actions={<Button onClick={() => navigate({ view: "encounters" })}>{t("Go to Encounters")}</Button>}>
            
            {t("The economy is computed from how much gold heroes actually earn. Run an encounter simulation first; its waves are the gold sources and your items are the sinks.")}
          </EmptyState>
        </div>
      </div>
    );

  const items = [...project.items].sort((a, b) => a.cost - b.cost);
  const totalPossible = run.inputs.waves.reduce((sum, w) => sum + w.reward, 0);

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={t("Economy")} description={t("Gold sources (wave rewards) vs sinks (item costs). Numbers come from the per-run gold of a saved encounter simulation.")} />
      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="econ-run" className="text-xs text-muted-foreground">
              
              {t("Encounter run")}
            </Label>
            <Select value={run.id} onValueChange={setRunId}>
              <SelectTrigger id="econ-run" className="w-[28rem] max-w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {runs.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.config.encounterName} · {r.config.heroName} · {t("{n} runs · seed {seed}", { n: r.completed.toLocaleString(), seed: r.config.masterSeed })}
                    {r.isComplete ? "" : t(" · incomplete")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            
            {t("Hero stats are frozen as they were at run time (including equipment). To see how an item changes earnings, equip it and run the encounter again.")}
          </p>
        </div>
        <IncompleteBanner run={run} />

        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            [t("Mean gold per run"), s.meanGold.toFixed(1), t("median {medianGold}", { medianGold: s.medianGold })],
            [t("Max gold per run"), `${totalPossible}`, t("if every wave is cleared")],
            [t("Full clear"), pct(s.fullClear.p), `95%: ${ciText(s.fullClear.ci)}`],
            [t("Runs (n)"), s.n.toLocaleString(), t("seed {masterSeed}", { masterSeed: run.config.masterSeed })],
          ].map(([l, v, h]) => (
            <div key={l} className="rounded-md border border-border bg-card p-3">
              <dt className="text-xs text-muted-foreground">{l}</dt>
              <dd className="text-base font-semibold tabular-nums">{v}</dd>
              <dd className="text-xs text-muted-foreground">{h}</dd>
            </div>
          ))}
        </dl>

        <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
          <section aria-labelledby="src-h" className="rounded-lg border border-border bg-card p-4">
            <h2 id="src-h" className="mb-2 text-sm font-semibold">
              
              {t("Sources — wave rewards")}
            </h2>
            <table className="w-full text-sm">
              <caption className="sr-only">{t("Expected gold contributed by each wave")}</caption>
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-1.5 text-left font-medium">{t("Wave")}</th>
                  <th scope="col" className="py-1.5 text-right font-medium">{t("Reward")}</th>
                  <th scope="col" className="py-1.5 text-right font-medium">{t("Cleared in")}</th>
                  <th scope="col" className="py-1.5 text-right font-medium">{t("Expected gold / run")}</th>
                </tr>
              </thead>
              <tbody>
                {s.waves.map((w, i) => (
                  <tr key={i} className="border-t border-border/60">
                    <th scope="row" className="py-1.5 text-left font-normal">
                      {i + 1}. {w.name}
                    </th>
                    <td className="py-1.5 text-right tabular-nums">{w.reward}g</td>
                    <td className="py-1.5 text-right tabular-nums">{t("{p} of runs", { p: pct(w.survival.p) })}</td>
                    <td className="py-1.5 text-right tabular-nums">{(w.reward * w.survival.p).toFixed(1)}g</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <th scope="row" className="py-1.5 text-left font-medium" colSpan={3}>
                    
                    {t("Total")}
                  </th>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{s.meanGold.toFixed(1)}g</td>
                </tr>
              </tfoot>
            </table>
            <p className="mt-2 text-xs text-muted-foreground">{t("Rewards from waves few heroes reach contribute little gold, however large they are.")}</p>
          </section>

          <section aria-labelledby="sink-h" className="rounded-lg border border-border bg-card p-4">
            <h2 id="sink-h" className="mb-2 text-sm font-semibold">
              
              {t("Sinks — item costs")}
            </h2>
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                
                {t("No items yet.")} <a className="text-brand-text underline" href={routeHref({ view: "equipment" })}>{t("Create items in Equipment")}</a> {t("to see how long they take to afford.")}
              </p>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">{t("How many runs it takes to afford each item")}</caption>
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-1.5 text-left font-medium">{t("Item")}</th>
                    <th scope="col" className="py-1.5 text-right font-medium">{t("Cost")}</th>
                    <th scope="col" className="py-1.5 text-right font-medium">{t("Expected runs to afford")}</th>
                    <th scope="col" className="py-1.5 text-right font-medium">{t("One run is enough")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const a = affordability(run.batch.gold, it.cost);
                    return (
                      <tr key={it.id} className="border-t border-border/60">
                        <th scope="row" className="py-1.5 text-left font-normal">
                          <a href={routeHref({ view: "equipment", id: it.id })} className="underline-offset-2 hover:underline">
                            {it.name}
                          </a>
                          <span className="block text-xs text-muted-foreground">{modsSummary(it.mods)}</span>
                        </th>
                        <td className="py-1.5 text-right tabular-nums">{it.cost}g</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">{Number.isFinite(a.expectedRuns) ? `≈ ${a.expectedRuns.toFixed(1)}` : t("never (no gold earned)")}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {pct(a.pSingleRun.p)} <span className="text-xs text-muted-foreground">({ciText(a.pSingleRun.ci)})</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <Histogram title={t("Gold earned per run")} values={run.batch.gold} unit={t("gold")} format={(v) => v.toFixed(0)} />
        </div>

        <details className="rounded-md border border-border bg-background p-3 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 font-medium">
            <Info className="size-4 text-brand" aria-hidden /> {t("How these numbers are calculated")}
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            <li>{t("Each run earns the reward of every wave it clears; a run ends at the first lost or drawn wave.")}</li>
            <li><strong className="text-foreground">{t("Expected gold per wave")}</strong> {t("= reward × share of all runs that cleared it. The total equals the mean gold per run.")}</li>
            <li><strong className="text-foreground">{t("Expected runs to afford")}</strong> {t("= item cost ÷ mean gold per run. It assumes the hero's results stay the same between runs (no gear bought on the way).")}</li>
            <li><strong className="text-foreground">{t("One run is enough")}</strong> {t("= share of runs that alone earned at least the item's cost, with a 95% Wilson interval.")}</li>
          </ul>
        </details>
      </div>
    </div>
  );
}
