import { ArrowLeftRight, BarChart3, Dices, Loader2, Play, Square, Swords, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { navigate, routeHref, useRoute } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { summarizeDuel } from "@/engine/analysis";
import { BATTLE_COUNTS, runDuel } from "@/engine/duel";
import { normalizeSeed, randomMasterSeed } from "@/engine/prng";
import { isDuelRun, runLabel, type DuelRun } from "@/engine/run";
import { cn } from "@/lib/utils";
import { useAppStore, useProject } from "@/store/context";
import { EventLog, Histogram, IncompleteBanner, MetricsHelp, OutcomeBar, RateTable, StatGrid } from "../sim/results";

export function CombatLabView() {
  const project = useProject();
  const allRuns = useAppStore((s) => s.runs);
  const runs = useMemo(() => allRuns.filter(isDuelRun), [allRuns]);
  const activeJob = useAppStore((s) => s.activeJob);
  const { startDuel, cancelJob, deleteRun } = useAppStore((s) => s);
  const route = useRoute();
  const ids = useId();

  const chars = project.characters;
  const [aId, setAId] = useState(chars[0]?.id ?? "");
  const [bId, setBId] = useState(chars[1]?.id ?? "");
  const [battles, setBattles] = useState<number>(1000);
  const [seedText, setSeedText] = useState(() => String(randomMasterSeed()));
  const [readyAtStart, setReadyAtStart] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  // Keep selections valid when characters change.
  useEffect(() => {
    if (!chars.some((c) => c.id === aId)) setAId(chars[0]?.id ?? "");
    if (!chars.some((c) => c.id === bId)) setBId(chars.find((c) => c.id !== aId)?.id ?? "");
  }, [chars, aId, bId]);

  const selected: DuelRun | undefined = runs.find((r) => r.id === route.id) ?? runs[0];
  const seedValid = /^\d+$/.test(seedText.trim()) && Number(seedText) <= 4294967295;

  async function run() {
    if (!seedValid) return setErrors(["Master seed must be a whole number from 0 to 4,294,967,295."]);
    const r = startDuel({ aId, bId, battles, masterSeed: normalizeSeed(Number(seedText)), skillsReadyAtStart: readyAtStart });
    if (!r.ok) return setErrors(r.errors);
    setErrors([]);
    try {
      const done = await r.value;
      navigate({ view: "combat", id: done.id }, { replace: true });
      if (done.isComplete) toast.success(`Finished ${done.completed.toLocaleString()} battles.`);
      else toast.warning(`Cancelled — kept ${done.completed.toLocaleString()} of ${done.requested.toLocaleString()} battles, marked incomplete.`);
    } catch (e) {
      toast.error(`Simulation failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (chars.length < 2)
    return (
      <div className="h-full overflow-y-auto">
        <PageHeader title="Combat Lab" description="Seeded 1v1 battle simulation." />
        <div className="p-6">
          <EmptyState icon={Swords} title="Add at least two characters" actions={<Button onClick={() => navigate({ view: "characters" })}>Go to Characters</Button>}>
            A duel needs two combatants. Create characters (and optionally skills), then come back to simulate.
          </EmptyState>
        </div>
      </div>
    );

  const charOptions = chars.map((c) => (
    <SelectItem key={c.id} value={c.id}>
      {c.name || "Unnamed"}
    </SelectItem>
  ));

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto" aria-label="Combat Lab">
        <PageHeader
          title="Combat Lab"
          description={`Seeded 1v1 simulation using this project's rules (${project.rules.damageFormula === "ratio" ? `ratio, K = ${project.rules.ratioK}` : "subtractive"}).`}
        />
        <div className="flex flex-col gap-6 p-6">
          <form
            className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
            aria-label="Simulation setup"
          >
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${ids}-a`} className="text-xs text-muted-foreground">
                  <span className="mr-1 inline-block size-2.5 rounded-sm bg-chart-1" aria-hidden /> Side A
                </Label>
                <Select value={aId} onValueChange={setAId}>
                  <SelectTrigger id={`${ids}-a`} className="w-full">
                    <SelectValue placeholder="Choose a character" />
                  </SelectTrigger>
                  <SelectContent>{charOptions}</SelectContent>
                </Select>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Swap sides" onClick={() => { setAId(bId); setBId(aId); }}>
                <ArrowLeftRight aria-hidden />
              </Button>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${ids}-b`} className="text-xs text-muted-foreground">
                  <span className="mr-1 inline-block size-2.5 rounded-sm bg-chart-2" aria-hidden /> Side B
                </Label>
                <Select value={bId} onValueChange={setBId}>
                  <SelectTrigger id={`${ids}-b`} className="w-full">
                    <SelectValue placeholder="Choose a character" />
                  </SelectTrigger>
                  <SelectContent>{charOptions}</SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <fieldset className="flex flex-col gap-1.5">
                <legend className="mb-1.5 text-xs text-muted-foreground">Battles</legend>
                <div className="flex rounded-lg border border-input p-0.5" role="radiogroup" aria-label="Number of battles">
                  {BATTLE_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={battles === n}
                      onClick={() => setBattles(n)}
                      className={cn("rounded-md px-3 py-1 text-sm tabular-nums", battles === n ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
                    >
                      {n.toLocaleString()}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${ids}-seed`} className="text-xs text-muted-foreground">
                  Master seed
                </Label>
                <div className="flex gap-1">
                  <Input id={`${ids}-seed`} value={seedText} onChange={(e) => setSeedText(e.target.value)} inputMode="numeric" className="w-36 tabular-nums" aria-invalid={!seedValid || undefined} />
                  <Button type="button" variant="outline" size="icon" aria-label="New random seed" title="New random seed" onClick={() => setSeedText(String(randomMasterSeed()))}>
                    <Dices aria-hidden />
                  </Button>
                </div>
              </div>
              <label className="flex h-8 items-center gap-2 text-sm">
                <input type="checkbox" checked={readyAtStart} onChange={(e) => setReadyAtStart(e.target.checked)} className="size-4 accent-[var(--brand)]" />
                Skills ready at battle start
              </label>
              <div className="ml-auto flex items-center gap-2">
                {activeJob ? (
                  <Button type="button" variant="outline" onClick={cancelJob} disabled={activeJob.cancelling}>
                    <Square aria-hidden /> {activeJob.cancelling ? "Cancelling…" : "Cancel"}
                  </Button>
                ) : (
                  <Button type="submit">
                    <Play aria-hidden /> Run {battles.toLocaleString()} battles
                  </Button>
                )}
              </div>
            </div>

            {errors.length > 0 && (
              <ul role="alert" className="list-disc rounded-md border border-destructive/50 bg-destructive/10 p-3 pl-7 text-sm">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            {activeJob && (
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden /> {activeJob.label}
                  </span>
                  <span className="tabular-nums">
                    {activeJob.completed.toLocaleString()} / {activeJob.requested.toLocaleString()}
                  </span>
                </div>
                <div role="progressbar" aria-label="Simulation progress" aria-valuemin={0} aria-valuemax={activeJob.requested} aria-valuenow={activeJob.completed} className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-brand transition-[width]" style={{ width: `${(activeJob.completed / activeJob.requested) * 100}%` }} />
                </div>
              </div>
            )}
          </form>

          {selected ? <RunResult key={selected.id} run={selected} /> : <p className="text-sm text-muted-foreground">No runs yet. Pick two characters and press Run.</p>}
        </div>
      </section>

      <aside aria-label="Run history" className="flex w-72 shrink-0 flex-col border-l border-border bg-card max-xl:w-64">
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">Runs</h2>
        {runs.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Runs are saved here with their seed and inputs, so you can come back and replay them.</p>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {runs.map((r) => (
              <li key={r.id} className={cn("flex items-start gap-1 border-b border-border/60 px-2 py-2", r.id === selected?.id && "bg-accent")}>
                <a href={routeHref({ view: "combat", id: r.id })} aria-current={r.id === selected?.id ? "true" : undefined} className="min-w-0 flex-1 rounded px-2 py-0.5 text-sm">
                  <span className="block truncate font-medium">{runLabel(r)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.completed.toLocaleString()} battles · seed {r.config.masterSeed}
                    {!r.isComplete && <span className="ml-1 font-semibold text-warning">· incomplete</span>}
                  </span>
                </a>
                <Button variant="ghost" size="icon-xs" aria-label={`Delete run ${runLabel(r)}`} onClick={() => setConfirmDelete(r.id)}>
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Delete this run?"
        description="Its results and replay data are removed. This cannot be undone."
        confirmLabel="Delete run"
        onConfirm={async () => {
          if (confirmDelete) await deleteRun(confirmDelete);
          setConfirmDelete(null);
          navigate({ view: "combat" }, { replace: true });
        }}
      />
    </div>
  );
}

function RunResult({ run }: { run: DuelRun }) {
  const s = useMemo(() => summarizeDuel(run.battles), [run]);
  const { aName, bName } = run.config;
  return (
    <section aria-label="Run results" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{runLabel(run)}</h2>
        <span className="text-xs text-muted-foreground">
          n = {s.n.toLocaleString()} · seed {run.config.masterSeed} · engine {run.engineVersion} · {run.inputs.rules.damageFormula} · {new Date(run.createdAt).toLocaleString()}
        </span>
      </div>
      <IncompleteBanner run={run} />
      <div className="rounded-lg border border-border bg-card p-4">
        <OutcomeBar s={s} aName={aName} bName={bName} />
      </div>
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <RateTable s={s} aName={aName} bName={bName} />
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <Histogram title="Battle duration (s)" values={run.battles.durationMs.map((d) => d / 1000)} unit="s" />
        </div>
      </div>
      <StatGrid s={s} aName={aName} bName={bName} />
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => navigate({ view: "analytics", id: run.id })}>
          <BarChart3 aria-hidden /> Open in Analytics
        </Button>
      </div>
      <Replay run={run} />
      <MetricsHelp />
    </section>
  );
}

/** Re-simulates one battle from its derived seed and shows the full event log. */
export function Replay({ run }: { run: DuelRun }) {
  const id = useId();
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const max = run.completed - 1;
  const findFirst = (code: number) => run.battles.outcome.indexOf(code);
  const result = useMemo(() => (shown === null ? null : runDuel(run.inputs, run.config.masterSeed, shown, true)), [run, shown]);
  const show = (i: number) => {
    if (i < 0 || i > max) return;
    setIndex(i);
    setShown(i);
  };

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        Replay a single battle
      </h3>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-i`} className="text-xs text-muted-foreground">
            Battle # (0–{max.toLocaleString()})
          </Label>
          <Input id={`${id}-i`} type="number" min={0} max={max} value={index} onChange={(e) => setIndex(Number(e.target.value))} className="w-28 tabular-nums" />
        </div>
        <Button size="sm" onClick={() => show(Math.trunc(index))}>
          Replay
        </Button>
        {(
          [
            [0, `First ${run.config.aName} win`],
            [1, `First ${run.config.bName} win`],
            [2, "First draw"],
          ] as const
        ).map(([code, label]) => {
          const i = findFirst(code);
          return (
            <Button key={code} size="sm" variant="outline" disabled={i < 0} onClick={() => show(i)} title={i < 0 ? "None in this run" : `Battle #${i}`}>
              {label}
            </Button>
          );
        })}
      </div>
      {result && shown !== null && (
        <>
          <p className="text-sm" aria-live="polite">
            Battle #{shown} — {result.winner === 0 ? `${run.config.aName} wins` : result.winner === 1 ? `${run.config.bName} wins` : `Draw (${result.reason})`} after {(result.durationMs / 1000).toFixed(2)} s, {result.events} actions.
          </p>
          <EventLog events={result.log ?? []} names={[[run.config.aName], [run.config.bName]]} />
        </>
      )}
    </section>
  );
}
