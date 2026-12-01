import { ArrowDown, ArrowUp, Copy, Dices, Loader2, Play, Plus, Square, Trash2, Waves as WavesIcon, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, ErrorBar, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { navigate, routeHref, useRoute } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createWave } from "@/domain/defaults";
import { waveOps } from "@/domain/operations";
import type { Encounter } from "@/domain/types";
import { issuesByField, validateEncounter } from "@/domain/validation";
import { BATTLE_COUNTS } from "@/engine/duel";
import { runEncounterOnce, summarizeEncounter, type EncounterSummary } from "@/engine/encounter";
import { normalizeSeed, randomMasterSeed } from "@/engine/prng";
import { isEncounterRun, type EncounterRun } from "@/engine/run";
import { cn } from "@/lib/utils";
import { useAppStore, useProject } from "@/store/context";
import { ciText, EventLog, IncompleteBanner, pct } from "../sim/results";
import { currentLang, t, tx } from "@/i18n";

export function EncountersView() {
  const project = useProject();
  const addEncounter = useAppStore((s) => s.addEncounter);
  const route = useRoute();
  const selected = project.encounters.find((e) => e.id === route.id) ?? project.encounters[0];
  const create = () => {
    const r = addEncounter({ name: t("New Encounter"), heroId: project.characters[0]?.id ?? "" });
    if (r.ok) navigate({ view: "encounters", id: r.value }, { replace: true });
  };

  return (
    <div className="flex h-full min-h-0">
      <nav aria-label={t("Encounters")} className="flex w-60 shrink-0 flex-col border-r border-border bg-card/40">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold">{t("Encounters")}</h2>
          <Button size="icon-sm" variant="ghost" aria-label={t("New encounter")} onClick={create}>
            <Plus aria-hidden />
          </Button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {project.encounters.map((e) => (
            <li key={e.id}>
              <a
                href={routeHref({ view: "encounters", id: e.id })}
                aria-current={e.id === selected?.id ? "page" : undefined}
                className={cn("block border-b border-border/60 px-4 py-2.5 text-sm hover:bg-accent/60", e.id === selected?.id && "bg-accent shadow-[inset_2px_0_0_var(--brand)]")}
              >
                <span className="block truncate font-medium">{e.name || t("Unnamed")}</span>
                <span className="text-xs text-muted-foreground">{t("{n} waves", { n: e.waves.length })}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto" aria-label={t("Encounter")}>
        <PageHeader title={t("Encounters")} description={t("A hero fights waves in order, carrying HP between them. Simulate many runs to see the difficulty curve.")} />
        {selected ? (
          <EncounterEditor key={selected.id} encounter={selected} />
        ) : (
          <div className="p-6">
            <EmptyState icon={WavesIcon} title={t("No encounters yet")} actions={<Button onClick={create} disabled={project.characters.length === 0}><Plus aria-hidden /> {t("New encounter")}</Button>}>
              {project.characters.length === 0 ? t("Create characters first: a hero and some enemies.") : t("Build a sequence of waves for a hero to fight through, roguelite-style.")}
            </EmptyState>
          </div>
        )}
      </section>
    </div>
  );
}

function EncounterEditor({ encounter: e }: { encounter: Encounter }) {
  const project = useProject();
  const { updateEncounter, duplicateEncounter, deleteEncounter } = useAppStore((s) => s);
  const id = useId();
  const [confirm, setConfirm] = useState(false);
  const charIds = useMemo(() => new Set(project.characters.map((c) => c.id)), [project.characters]);
  const errs = issuesByField(validateEncounter(e, charIds), currentLang());
  const names = new Map(project.characters.map((c) => [c.id, c.name]));
  const set = (patch: Partial<Omit<Encounter, "id">>) => {
    const r = updateEncounter(e.id, patch);
    if (!r.ok) toast.error(r.errors.join(" "));
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-card p-4 lg:grid-cols-3">
        <TextField label={t("Name")} value={e.name} onCommit={(name) => set({ name })} errors={errs.name ?? []} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-hero`} className="text-xs font-medium text-muted-foreground">
            
            {t("Hero")}
          </Label>
          <Select value={e.heroId || undefined} onValueChange={(heroId) => set({ heroId })}>
            <SelectTrigger id={`${id}-hero`} className="w-full" aria-invalid={!!errs.heroId || undefined}>
              <SelectValue placeholder={t("Choose a hero")} />
            </SelectTrigger>
            <SelectContent>
              {project.characters.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errs.heroId && <p className="text-xs text-destructive">{errs.heroId.join(" ")}</p>}
        </div>
        <NumberField label={t("Heal after each wave (0–1 of max HP)")} value={e.healBetweenWaves} onCommit={(healBetweenWaves) => set({ healBetweenWaves })} errors={errs.healBetweenWaves ?? []} hint={t("= {v}% of max HP", { v: Math.round(e.healBetweenWaves * 100) })} />
        <div className="lg:col-span-3">
          <TextAreaField label={t("Description")} value={e.description} onCommit={(description) => set({ description })} rows={2} />
        </div>
        <div className="flex gap-2 lg:col-span-3">
          <Button variant="outline" size="sm" onClick={() => { const r = duplicateEncounter(e.id); if (r.ok) navigate({ view: "encounters", id: r.value }, { replace: true }); }}>
            <Copy aria-hidden /> {t("Duplicate")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setConfirm(true)}>
            <Trash2 aria-hidden className="text-destructive" /> {t("Delete")}
          </Button>
        </div>
      </div>

      <section aria-labelledby={`${id}-waves`} className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 id={`${id}-waves`} className="text-sm font-semibold">
            
            {t("Waves ({n})", { n: e.waves.length })}
          </h3>
          <Button size="sm" variant="outline" onClick={() => set({ waves: waveOps.add(e.waves, createWave({ name: t("Wave {n}", { n: e.waves.length + 1 }) })) })}>
            <Plus aria-hidden /> {t("Add wave")}
          </Button>
        </div>
        {errs.waves && <p className="text-sm text-destructive">{errs.waves.join(" ")}</p>}
        <ol className="flex flex-col gap-2">
          {e.waves.map((w, i) => (
            <li key={w.id} data-testid="wave" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
              <div className="flex flex-wrap items-end gap-2">
                <span className="grid size-6 place-items-center rounded bg-muted text-xs tabular-nums" aria-label={t("Wave {n}", { n: i + 1 })}>
                  {i + 1}
                </span>
                <TextField className="min-w-40 flex-1" label={t("Wave name")} value={w.name} onCommit={(name) => set({ waves: waveOps.update(e.waves, w.id, { name }) })} />
                <NumberField className="w-32" label={t("Reward (gold)")} value={w.reward} onCommit={(reward) => set({ waves: waveOps.update(e.waves, w.id, { reward }) })} errors={errs[`waves.${i}.reward`] ?? []} suffix="g" />
                <Button variant="ghost" size="icon-sm" disabled={i === 0} aria-label={t("Move wave {n} up", { n: i + 1 })} onClick={() => set({ waves: waveOps.move(e.waves, i, i - 1) })}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button variant="ghost" size="icon-sm" disabled={i === e.waves.length - 1} aria-label={t("Move wave {n} down", { n: i + 1 })} onClick={() => set({ waves: waveOps.move(e.waves, i, i + 1) })}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={t("Remove wave {n}", { n: i + 1 })} onClick={() => set({ waves: waveOps.remove(e.waves, w.id) })}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">{t("Enemies:")}</span>
                {w.enemyIds.map((eid, j) => (
                  <span key={`${eid}-${j}`} className="inline-flex items-center gap-1 rounded-md border border-border bg-background py-0.5 pr-0.5 pl-2 text-sm">
                    {names.get(eid) ?? t("Missing")}
                    <Button variant="ghost" size="icon-xs" aria-label={t("Remove {v} from wave {n}", { v: names.get(eid) ?? "enemy", n: i + 1 })} onClick={() => set({ waves: waveOps.update(e.waves, w.id, { enemyIds: w.enemyIds.filter((_, k) => k !== j) }) })}>
                      <X aria-hidden />
                    </Button>
                  </span>
                ))}
                <Select value="" onValueChange={(cid) => set({ waves: waveOps.update(e.waves, w.id, { enemyIds: [...w.enemyIds, cid] }) })}>
                  <SelectTrigger size="sm" aria-label={t("Add an enemy to wave {n}", { n: i + 1 })} className="w-40">
                    <span className="flex items-center gap-1 text-placeholder">
                      <Plus className="size-3.5" aria-hidden />
                      <SelectValue placeholder={t("Add enemy")} />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {project.characters.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errs[`waves.${i}.enemyIds`] && <span className="text-xs text-destructive">{errs[`waves.${i}.enemyIds`]!.join(" ")}</span>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <EncounterSimulation encounter={e} />

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("Delete \"{v}\"?", { v: e.name || t("Unnamed encounter") })}
        description={t("The encounter and its waves are removed. Saved runs keep their frozen inputs. This cannot be undone.")}
        confirmLabel={t("Delete encounter")}
        onConfirm={() => {
          deleteEncounter(e.id);
          setConfirm(false);
          navigate({ view: "encounters" }, { replace: true });
        }}
      />
    </div>
  );
}

function EncounterSimulation({ encounter: e }: { encounter: Encounter }) {
  const id = useId();
  const allRuns = useAppStore((s) => s.runs);
  const activeJob = useAppStore((s) => s.activeJob);
  const { startEncounter, cancelJob, deleteRun } = useAppStore((s) => s);
  const runs = useMemo(() => allRuns.filter(isEncounterRun).filter((r) => r.config.encounterId === e.id), [allRuns, e.id]);
  const [count, setCount] = useState<number>(1000);
  const [seed, setSeed] = useState(() => String(randomMasterSeed()));
  const [errors, setErrors] = useState<string[]>([]);
  const [shownId, setShownId] = useState<string | null>(null);
  const run = runs.find((r) => r.id === shownId) ?? runs[0];

  async function go() {
    if (!/^\d+$/.test(seed.trim()) || Number(seed) > 4294967295) return setErrors([t("Master seed must be a whole number from 0 to 4,294,967,295.")]);
    const r = startEncounter({ encounterId: e.id, runs: count, masterSeed: normalizeSeed(Number(seed)), skillsReadyAtStart: true });
    if (!r.ok) return setErrors(r.errors);
    setErrors([]);
    const done = await r.value;
    setShownId(done.id);
    if (done.isComplete) toast.success(t("Finished {completed} encounter runs.", { completed: done.completed.toLocaleString() }));
    else toast.warning(t("Cancelled — kept {completed} of {requested} runs, marked incomplete.", { completed: done.completed.toLocaleString(), requested: done.requested.toLocaleString() }));
  }

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-4">
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        
        {t("Simulate")}
      </h3>
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-n`} className="text-xs text-muted-foreground">{t("Encounter runs")}</Label>
          <Select value={String(count)} onValueChange={(v) => setCount(Number(v))}>
            <SelectTrigger id={`${id}-n`} className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {BATTLE_COUNTS.map((n) => (
                <SelectItem key={n} value={String(n)}>{n.toLocaleString()}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-seed`} className="text-xs text-muted-foreground">{t("Master seed")}</Label>
          <div className="flex gap-1">
            <Input id={`${id}-seed`} value={seed} onChange={(ev) => setSeed(ev.target.value)} className="w-36 tabular-nums" inputMode="numeric" />
            <Button type="button" variant="outline" size="icon" aria-label={t("New random seed")} onClick={() => setSeed(String(randomMasterSeed()))}>
              <Dices aria-hidden />
            </Button>
          </div>
        </div>
        {activeJob ? (
          <Button variant="outline" onClick={cancelJob} disabled={activeJob.cancelling}>
            <Square aria-hidden /> {activeJob.cancelling ? t("Cancelling…") : t("Cancel")}
          </Button>
        ) : (
          <Button onClick={() => void go()}>
            <Play aria-hidden /> {t("Run {n} encounters", { n: count.toLocaleString() })}
          </Button>
        )}
        {activeJob && (
          <div className="flex min-w-60 flex-1 flex-col gap-1">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden /> {activeJob.completed.toLocaleString()} / {activeJob.requested.toLocaleString()}
            </span>
            <div role="progressbar" aria-label={t("Encounter simulation progress")} aria-valuemin={0} aria-valuemax={activeJob.requested} aria-valuenow={activeJob.completed} className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-brand" style={{ width: `${(activeJob.completed / activeJob.requested) * 100}%` }} />
            </div>
          </div>
        )}
        {errors.length > 0 && (
          <ul role="alert" className="w-full list-disc rounded-md border border-destructive/50 bg-destructive/10 p-3 pl-7 text-sm">
            {errors.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </div>

      {runs.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("Saved runs:")}</span>
          {runs.map((r) => (
            <span key={r.id} className="inline-flex items-center">
              <Button size="xs" variant={r.id === run?.id ? "default" : "outline"} onClick={() => setShownId(r.id)}>
                {new Date(r.createdAt).toLocaleTimeString()} {t("· seed")} {r.config.masterSeed}
                {!r.isComplete && t(" · incomplete")}
              </Button>
              <Button size="icon-xs" variant="ghost" aria-label={t("Delete run from {v}", { v: new Date(r.createdAt).toLocaleTimeString() })} onClick={() => void deleteRun(r.id)}>
                <X aria-hidden />
              </Button>
            </span>
          ))}
        </div>
      )}
      {run ? <EncounterResults key={run.id} run={run} /> : <p className="text-sm text-muted-foreground">{t("No runs yet for this encounter.")}</p>}
    </section>
  );
}

export function EncounterResults({ run }: { run: EncounterRun }) {
  const s: EncounterSummary = useMemo(() => summarizeEncounter(run.batch, run.inputs.waves), [run]);
  const data = s.waves.map((w, i) => ({
    name: `${i + 1}. ${w.name}`,
    survival: w.survival.p * 100,
    err: [(w.survival.p - w.survival.ci.lo) * 100, (w.survival.ci.hi - w.survival.p) * 100] as [number, number],
  }));
  return (
    <div className="flex flex-col gap-4" aria-label={t("Encounter results")}>
      <p className="text-xs text-muted-foreground">
        {run.config.heroName} · n = {s.n.toLocaleString()} {t("· seed")} {run.config.masterSeed} {t("· engine")} {run.engineVersion} {t("· heal")} {Math.round(run.inputs.healBetweenWaves * 100)}% · {new Date(run.createdAt).toLocaleString()}
      </p>
      <IncompleteBanner run={run} />
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          [t("Full clear"), `${pct(s.fullClear.p)}`, `95%: ${ciText(s.fullClear.ci)}`],
          [t("Mean waves cleared"), s.meanWavesCleared.toFixed(2), t("of {count}", { count: s.waves.length })],
          [t("Gold per run"), s.meanGold.toFixed(1), t("median {medianGold}", { medianGold: s.medianGold })],
          [t("Mean run time"), `${s.meanDurationS.toFixed(1)} s`, t("{defeated} defeats · {simultaneousDeath} draws", { defeated: s.ends.defeated.toLocaleString(), simultaneousDeath: (s.ends.maxBattleTime + s.ends.maxEvents + s.ends.simultaneousDeath).toLocaleString() })],
        ].map(([l, v, h]) => (
          <div key={l} className="rounded-md border border-border bg-background p-3">
            <dt className="text-xs text-muted-foreground">{l}</dt>
            <dd className="text-base font-semibold tabular-nums">{v}</dd>
            <dd className="text-xs text-muted-foreground">{h}</dd>
          </div>
        ))}
      </dl>
      <figure className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
        <figcaption className="text-sm font-semibold">{t("Difficulty curve — share of all runs still alive after each wave (95% interval bars)")}</figcaption>
        <div className="h-56" role="img" aria-label={t("Survival after each wave: {v}. The table below has exact values.", { v: s.waves.map((w, i) => t("wave {n} {p}", { n: i + 1, p: pct(w.survival.p) })).join(", ") })}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -12 }} barCategoryGap="30%">
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--chart-grid)" }} interval={0} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)", fontSize: 12 }}
                formatter={(v) => [`${Number(v).toFixed(1)}%`, t("Alive after wave")]}
              />
              <Bar dataKey="survival" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
                <ErrorBar dataKey="err" width={6} stroke="var(--foreground)" strokeWidth={1} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <caption className="px-4 pt-3 text-left text-xs text-muted-foreground">
            
            {t("Clear given reached = cleared ÷ runs that started the wave (how hard the wave is for heroes who get there). Alive after = cleared ÷ all runs. Intervals are 95% Wilson.")}
          </caption>
          <thead className="text-muted-foreground">
            <tr>
              {[t("Wave"), t("Reward"), t("Reached"), t("Clear given reached"), t("Alive after wave"), t("Mean hero HP after")].map((h, i) => (
                <th key={h} scope="col" className={`px-4 py-2 font-medium ${i === 0 ? "text-left" : "text-right"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.waves.map((w, i) => (
              <tr key={i} className="border-t border-border/60">
                <th scope="row" className="px-4 py-2 text-left font-normal">
                  {i + 1}. {w.name} <span className="text-xs text-muted-foreground">({run.inputs.waves[i]!.enemies.map((x) => x.name).join(", ")})</span>
                </th>
                <td className="px-4 py-2 text-right tabular-nums">{w.reward}g</td>
                <td className="px-4 py-2 text-right tabular-nums">{w.reached.toLocaleString()}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {w.reached ? (
                    <>
                      {pct(w.clearGivenReached.p)} <span className="text-xs text-muted-foreground">({ciText(w.clearGivenReached.ci)})</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t("nobody reached")}</span>
                  )}
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {pct(w.survival.p)} <span className="text-xs text-muted-foreground">({ciText(w.survival.ci)})</span>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{w.meanHpAfter === null ? "—" : `${w.meanHpAfter.toFixed(0)} / ${run.inputs.hero.hp}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <EncounterReplay run={run} />
    </div>
  );
}

function EncounterReplay({ run }: { run: EncounterRun }) {
  const id = useId();
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const [wave, setWave] = useState(0);
  const result = useMemo(() => (shown === null ? null : runEncounterOnce(run.inputs, run.config.masterSeed, shown, true)), [run, shown]);
  const battle = result?.battles?.[wave];
  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <h4 id={`${id}-h`} className="text-sm font-semibold">
        
        {t("Replay one run")}
      </h4>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-i`} className="text-xs text-muted-foreground">{t("Run # (0–{max})", { max: (run.completed - 1).toLocaleString() })}</Label>
          <Input id={`${id}-i`} type="number" min={0} max={run.completed - 1} value={index} onChange={(ev) => setIndex(Number(ev.target.value))} className="w-28 tabular-nums" />
        </div>
        <Button size="sm" onClick={() => { const i = Math.trunc(index); if (i >= 0 && i < run.completed) { setShown(i); setWave(0); } }}>
          
          {t("Replay")}
        </Button>
      </div>
      {result && shown !== null && (
        <>
          <p className="text-sm" aria-live="polite">
            
            {t("Run #{n}: {how} · {gold} g earned · {secs} s", {
              n: shown,
              how: result.end === "cleared" ? t("cleared every wave") : t("ended in wave {w} ({end})", { w: result.wavesCleared + 1, end: tx(result.end) }),
              gold: result.gold,
              secs: (result.durationMs / 1000).toFixed(1),
            })}
          </p>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t("Choose a wave to inspect")}>
            {(result.battles ?? []).map((b, w) => (
              <Button key={w} size="xs" variant={w === wave ? "default" : "outline"} aria-pressed={w === wave} onClick={() => setWave(w)}>
                
                {t("Wave")} {w + 1}: {b.winner === 0 ? t("won") : b.winner === 1 ? t("lost") : t("draw")}
              </Button>
            ))}
          </div>
          {battle && <EventLog events={battle.log ?? []} names={[[run.inputs.hero.name], run.inputs.waves[wave]!.enemies.map((x, k, arr) => (arr.filter((y) => y.name === x.name).length > 1 ? `${x.name} #${k + 1}` : x.name))]} />}
        </>
      )}
    </section>
  );
}
