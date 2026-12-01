import { AlertTriangle, BarChart3, CheckCircle2, FileDown, Info, Target } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { navigate, routeHref, useRoute } from "@/app/router";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { summarizeDuel } from "@/engine/analysis";
import { runFileStem, runToCsv, runToJson } from "@/engine/export";
import { evaluateBalance, winRateTarget, type Hint } from "@/engine/hints";
import { isDuelRun, runLabel, type DuelRun } from "@/engine/run";
import { downloadText } from "@/lib/download";
import { useAppStore, useProject } from "@/store/context";
import { Replay } from "../combat/CombatLabView";
import { CompareRuns } from "../sim/Compare";
import { Histogram, IncompleteBanner, MetricsHelp, OutcomeBar, RateTable, SERIES, StatGrid } from "../sim/results";
import { fmt, t, tx } from "@/i18n";

const NONE = "__none";

export function AnalyticsView() {
  const project = useProject();
  const allRuns = useAppStore((s) => s.runs);
  const runs = useMemo(() => allRuns.filter(isDuelRun), [allRuns]);
  const route = useRoute();
  const run = runs.find((r) => r.id === route.id) ?? runs[0];
  const [compareId, setCompareId] = useState(NONE);
  const compare = runs.find((r) => r.id === compareId && r.id !== run?.id);

  if (!run)
    return (
      <div className="h-full overflow-y-auto">
        <PageHeader title={t("Analytics")} description={t("Win rates with confidence intervals, distributions, balance hints and comparisons.")} />
        <div className="p-6">
          <EmptyState icon={BarChart3} title={t("No simulation runs yet")} actions={<Button onClick={() => navigate({ view: "combat" })}>{t("Go to Combat Lab")}</Button>}>
            
            {t("Run a batch of battles in the Combat Lab first. Every run is saved with its seed and inputs and appears here.")}
          </EmptyState>
        </div>
      </div>
    );

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto" aria-label={t("Analytics")}>
        <PageHeader
          title={t("Analytics")}
          description={t("Statistics for one saved run. Rates use completed battles as the denominator and show 95% Wilson intervals.")}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => downloadText(`${runFileStem(run)}.csv`, runToCsv(run), "text/csv")}>
                <FileDown aria-hidden /> {t("CSV")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => downloadText(`${runFileStem(run)}.json`, runToJson(run), "application/json")}>
                <FileDown aria-hidden /> {t("JSON")}
              </Button>
            </>
          }
        />
        <div className="flex flex-col gap-5 p-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="analytics-run" className="text-xs text-muted-foreground">
                
                {t("Run")}
              </Label>
              <Select value={run.id} onValueChange={(id) => navigate({ view: "analytics", id }, { replace: true })}>
                <SelectTrigger id="analytics-run" className="w-96 max-w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {runs.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {runLabel(r)} · {r.completed.toLocaleString()} {t("· seed")} {r.config.masterSeed}
                      {r.isComplete ? "" : t(" · incomplete")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="analytics-compare" className="text-xs text-muted-foreground">
                
                {t("Compare with")}
              </Label>
              <Select value={compare ? compare.id : NONE} onValueChange={setCompareId}>
                <SelectTrigger id="analytics-compare" className="w-80 max-w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("No comparison")}</SelectItem>
                  {runs
                    .filter((r) => r.id !== run.id)
                    .map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {runLabel(r)} {t("· seed")} {r.config.masterSeed}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <RunAnalytics key={run.id} run={run} />
          {compare && <CompareRuns x={run} y={compare} xTitle={t("Selected run")} yTitle={t("Compared run")} />}
        </div>
      </section>
      <aside aria-label={t("Balance targets")} className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-border bg-card max-xl:w-72">
        <BalancePanel key={run.id} run={run} projectHasChars={project.characters.some((c) => c.id === run.config.aId) && project.characters.some((c) => c.id === run.config.bId)} />
      </aside>
    </div>
  );
}

function RunAnalytics({ run }: { run: DuelRun }) {
  const s = useMemo(() => summarizeDuel(run.battles), [run]);
  const { aName, bName } = run.config;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        {run.source.type === "snapshot" ? t("Version “{label}”", { label: run.source.label }) : t("Live project data at run time")} {" · "}
        {t("n = {n} of {requested} requested · master seed {seed} · engine {engine} · {formula} · skills {ready} at start", {
          n: s.n.toLocaleString(),
          requested: run.requested.toLocaleString(),
          seed: run.config.masterSeed,
          engine: run.engineVersion,
          formula: tx(run.inputs.rules.damageFormula) + (run.inputs.rules.damageFormula === "ratio" ? ` (K = ${run.inputs.rules.ratioK})` : ""),
          ready: run.config.skillsReadyAtStart ? t("ready") : t("on cooldown"),
        })}
      </p>
      <IncompleteBanner run={run} />
      <div className="rounded-lg border border-border bg-card p-4">
        <OutcomeBar s={s} aName={aName} bName={bName} />
      </div>
      <div className="rounded-lg border border-border bg-card p-4">
        <RateTable s={s} aName={aName} bName={bName} />
      </div>
      <StatGrid s={s} aName={aName} bName={bName} />
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <Histogram title={t("Battle duration (s)")} values={run.battles.durationMs.map((d) => d / 1000)} unit="s" />
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <Histogram title={t("Damage dealt per battle — {aName}", { aName: aName })} values={run.battles.damageA} unit={t("damage")} color={SERIES.a} format={(v) => v.toFixed(0)} />
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <Histogram title={t("Damage dealt per battle — {bName}", { bName: bName })} values={run.battles.damageB} unit={t("damage")} color={SERIES.b} format={(v) => v.toFixed(0)} />
        </div>
      </div>
      <Replay run={run} />
      <MetricsHelp>
        <li>
          <strong className="text-foreground">{t("Balance hints")}</strong> {t("only compare against targets you set. A hint calls something above or below target only when the whole 95% interval is past the boundary; otherwise it says \"inconclusive\".")}
        </li>
      </MetricsHelp>
    </div>
  );
}

const HINT_ICON = { ok: CheckCircle2, warn: AlertTriangle, info: Info } as const;
const HINT_CLS = { ok: "text-success", warn: "text-warning", info: "text-brand-text" } as const;
const HINT_LABEL = { ok: "On target", warn: "Off target", info: "Note" } as const;

function BalancePanel({ run, projectHasChars }: { run: DuelRun; projectHasChars: boolean }) {
  const project = useProject();
  const setMatchupTarget = useAppStore((s) => s.setMatchupTarget);
  const id = useId();
  const s = useMemo(() => summarizeDuel(run.battles), [run]);
  const hints: Hint[] = useMemo(
    () => evaluateBalance(s, project.balance, { aId: run.config.aId, bId: run.config.bId, aName: run.config.aName, isComplete: run.isComplete }),
    [s, project.balance, run],
  );
  const target = winRateTarget(project.balance, run.config.aId, run.config.bId);
  const existing = project.balance.matchups.find((m) => m.aId === run.config.aId && m.bId === run.config.bId);
  const [min, setMin] = useState(existing ? String(Math.round(existing.winRate.min * 100)) : "");
  const [max, setMax] = useState(existing ? String(Math.round(existing.winRate.max * 100)) : "");
  const [note, setNote] = useState(existing?.note ?? "");
  useEffect(() => {
    setMin(existing ? String(Math.round(existing.winRate.min * 100)) : "");
    setMax(existing ? String(Math.round(existing.winRate.max * 100)) : "");
    setNote(existing?.note ?? "");
  }, [existing]);

  const save = () => {
    const lo = Number(min) / 100;
    const hi = Number(max) / 100;
    if (min.trim() === "" || max.trim() === "" || !Number.isFinite(lo) || !Number.isFinite(hi) || lo < 0 || hi > 1 || lo > hi)
      return void toast.error(t("Enter a minimum and maximum between 0 and 100, with minimum ≤ maximum."));
    const r = setMatchupTarget(run.config.aId, run.config.bId, { min: lo, max: hi }, note);
    if (r.ok) toast.success(t("Matchup target saved."));
    else toast.error(r.errors.join(" "));
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Target className="size-4 text-brand" aria-hidden /> {t("Balance hints")}
      </h2>
      <ul className="flex flex-col gap-2">
        {hints.map((h, i) => {
          const Icon = HINT_ICON[h.level];
          return (
            <li key={i} className="rounded-md border border-border bg-background p-3 text-sm">
              <p className={`flex items-center gap-1.5 font-medium ${HINT_CLS[h.level]}`}>
                <Icon className="size-4" aria-hidden />
                {tx(HINT_LABEL[h.level])} · <span className="text-foreground">{fmt(h.metric)}</span>
              </p>
              <p className="mt-1">{fmt(h.message)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t("Based on:")} {fmt(h.basis)}</p>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby={`${id}-t`} className="flex flex-col gap-2 border-t border-border pt-4">
        <h3 id={`${id}-t`} className="text-sm font-semibold">
          
          {t("Target for")} {run.config.aName} {t("vs")} {run.config.bName}
        </h3>
        <p className="text-xs text-muted-foreground">
          {target ? t("Current: {min}–{max}% {source}.", { min: Math.round(target.range.min * 100), max: Math.round(target.range.max * 100), source: target.source === "matchup" ? t("(this matchup)") : t("(project default)") }) : t("No target set.")} {t("A designed counter can have a lopsided target. Project-wide defaults live in")}{" "}
          <a href={routeHref({ view: "settings" })} className="text-brand-text underline">
            
            {t("Project Settings")}
          </a>
          .
        </p>
        {projectHasChars ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`${id}-min`} className="text-xs text-muted-foreground">
                  
                  {t("Min win rate (%)")}
                </Label>
                <Input id={`${id}-min`} inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`${id}-max`} className="text-xs text-muted-foreground">
                  
                  {t("Max win rate (%)")}
                </Label>
                <Input id={`${id}-max`} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-note`} className="text-xs text-muted-foreground">
                
                {t("Why this target (optional)")}
              </Label>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("e.g. Bandit is meant to counter Guardian")} />
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={save}>
                
                {t("Save target")}
              </Button>
              {existing && (
                <Button size="sm" variant="outline" onClick={() => setMatchupTarget(run.config.aId, run.config.bId, null)}>
                  
                  {t("Clear")}
                </Button>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-warning">{t("One of these characters no longer exists in the project, so a matchup target can't be set.")}</p>
        )}
      </section>
    </div>
  );
}
