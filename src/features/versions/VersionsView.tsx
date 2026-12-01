import { Dices, GitBranch, Lock, Play, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Project, VersionSnapshot } from "@/domain/types";
import { diffVersions, snapshotAsProject, type FieldChange, type VersionDiff } from "@/domain/versions";
import { BATTLE_COUNTS } from "@/engine/duel";
import { normalizeSeed, randomMasterSeed } from "@/engine/prng";
import type { DuelRun } from "@/engine/run";
import { useAppStore, useProject } from "@/store/context";
import { CompareRuns } from "../sim/Compare";
import { numLocale, t } from "@/i18n";

const CURRENT = "__current";

export function VersionsView() {
  const project = useProject();
  const snapshots = useAppStore((s) => s.snapshots);
  const { createSnapshot, deleteSnapshot } = useAppStore((s) => s);
  const id = useId();
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [fromId, setFromId] = useState<string>(snapshots[0]?.id ?? "");
  const [toId, setToId] = useState<string>(CURRENT);
  const [confirmDelete, setConfirmDelete] = useState<VersionSnapshot | null>(null);

  const resolve = (sid: string): { label: string; data: Pick<VersionSnapshot, "rules" | "characters" | "skills">; snapshot?: VersionSnapshot } | null => {
    if (sid === CURRENT) return { label: t("Current project"), data: project };
    const s = snapshots.find((x) => x.id === sid);
    return s ? { label: s.label, data: s, snapshot: s } : null;
  };
  const from = resolve(fromId) ?? (snapshots[0] ? resolve(snapshots[0].id) : null);
  const to = resolve(toId);
  const diff = useMemo(() => (from && to ? diffVersions(from.data, to.data) : null), [from, to]);

  async function save() {
    const r = await createSnapshot(label, note);
    if (!r.ok) return void toast.error(r.errors.join(" "));
    toast.success(t("Saved version “{label}”.", { label: r.value.label }));
    setLabel("");
    setNote("");
    setFromId(r.value.id);
  }

  const options = (
    <>
      <SelectItem value={CURRENT}>{t("Current project (live)")}</SelectItem>
      {snapshots.map((s) => (
        <SelectItem key={s.id} value={s.id}>
          {s.label} · {new Date(s.createdAt).toLocaleString()}
        </SelectItem>
      ))}
    </>
  );

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto" aria-label={t("Versions")}>
        <PageHeader title={t("Versions")} description={t("Immutable snapshots of characters, skills and rules (plus the engine version). Compare any two, field by field, and A/B-test them on the same seed.")} />
        <div className="flex flex-col gap-6 p-6">
          {snapshots.length === 0 ? (
            <EmptyState icon={GitBranch} title={t("No versions saved yet")}>
              
              {t("Save a version before you tune numbers. You can then see exactly what changed and run the same matchup on both versions to check whether the change worked.")}
            </EmptyState>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${id}-from`} className="text-xs text-muted-foreground">
                    
                    {t("Version A (before)")}
                  </Label>
                  <Select value={from?.snapshot?.id ?? (fromId === CURRENT ? CURRENT : "")} onValueChange={setFromId}>
                    <SelectTrigger id={`${id}-from`} className="w-72">
                      <SelectValue placeholder={t("Choose a version")} />
                    </SelectTrigger>
                    <SelectContent>{options}</SelectContent>
                  </Select>
                </div>
                <span className="pb-2 text-muted-foreground" aria-hidden>
                  →
                </span>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${id}-to`} className="text-xs text-muted-foreground">
                    
                    {t("Version B (after)")}
                  </Label>
                  <Select value={toId} onValueChange={setToId}>
                    <SelectTrigger id={`${id}-to`} className="w-72">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>{options}</SelectContent>
                  </Select>
                </div>
              </div>
              {diff && from && to && <DiffView diff={diff} fromLabel={from.label} toLabel={to.label} />}
              {from && to && <AbTest project={project} from={from} to={to} />}
            </>
          )}
        </div>
      </section>

      <aside aria-label={t("Saved versions")} className="flex w-80 shrink-0 flex-col border-l border-border bg-card max-xl:w-72">
        <form
          className="flex flex-col gap-2 border-b border-border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <h2 className="text-sm font-semibold">{t("Save current state as a version")}</h2>
          <Label htmlFor={`${id}-label`} className="text-xs text-muted-foreground">
            
            {t("Label")}
          </Label>
          <Input id={`${id}-label`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("e.g. v0.3 — before Guardian nerf")} />
          <Label htmlFor={`${id}-note`} className="text-xs text-muted-foreground">
            
            {t("Note (optional)")}
          </Label>
          <Textarea id={`${id}-note`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit" size="sm">
            <Plus aria-hidden /> {t("Save version")}
          </Button>
        </form>
        <ul className="min-h-0 flex-1 overflow-y-auto" aria-label={t("Versions")}>
          {snapshots.map((s) => (
            <li key={s.id} className="flex items-start gap-2 border-b border-border/60 px-4 py-3 text-sm">
              <Lock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label={t("Immutable")} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.label}</p>
                <p className="text-xs text-muted-foreground">
                  {t("{when} · {chars} chars · {skills} skills · engine {engine}", { when: new Date(s.createdAt).toLocaleString(numLocale()), chars: s.characters.length, skills: s.skills.length, engine: s.engineVersion })}
                </p>
                {s.note && <p className="mt-1 text-xs">{s.note}</p>}
              </div>
              <Button variant="ghost" size="icon-xs" aria-label={t("Delete version {label}", { label: s.label })} onClick={() => setConfirmDelete(s)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      </aside>

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={t("Delete version “{v}”?", { v: confirmDelete?.label ?? "" })}
        description={t("Versions can't be edited, only deleted. Runs that used this version keep their own frozen inputs and stay replayable. This cannot be undone.")}
        confirmLabel={t("Delete version")}
        onConfirm={async () => {
          if (confirmDelete) await deleteSnapshot(confirmDelete.id);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}

/** Readable value for the diff: effects as "damage ×0.7", arrays joined, objects as key: value. */
export function showDiffValue(v: unknown): string {
  if (Array.isArray(v)) return v.length ? v.map(showDiffValue).join(", ") : t("none");
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.type === "damage") return t("damage ×{multiplier}", { multiplier: String(o.multiplier) });
    if (o.type === "trueDamage") return t("true damage ×{multiplier}", { multiplier: String(o.multiplier) });
    if (o.type === "armorBreak") return t("armor break −{amount} DEF for {duration}s", { amount: String(o.amount), duration: String(o.duration) });
    return Object.entries(o)
      .map(([k, x]) => `${k}: ${showDiffValue(x)}`)
      .join(", ");
  }
  return String(v);
}
const show = showDiffValue;

function Changes({ changes }: { changes: FieldChange[] }) {
  return (
    <ul className="mt-1 flex flex-col gap-0.5 text-xs">
      {changes.map((c) => (
        <li key={c.field} className="tabular-nums">
          <span className="text-muted-foreground">{c.field}:</span> <del className="text-destructive decoration-1">{show(c.before)}</del> <span aria-hidden>→</span>
          <span className="sr-only">{t("changed to")}</span> <ins className="text-success no-underline">{show(c.after)}</ins>
        </li>
      ))}
    </ul>
  );
}

function DiffView({ diff, fromLabel, toLabel }: { diff: VersionDiff; fromLabel: string; toLabel: string }) {
  const STATUS = { added: t("Added"), removed: t("Removed"), changed: t("Changed") } as const;
  const block = (title: string, items: VersionDiff["characters"]) =>
    items.length > 0 && (
      <div>
        <h4 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h4>
        <ul className="flex flex-col gap-2">
          {items.map((e) => (
            <li key={e.id} className="rounded-md border border-border bg-background p-2 text-sm">
              <span className="font-medium">{e.name}</span> <span className="text-xs text-muted-foreground">· {STATUS[e.status]}</span>
              {e.changes.length > 0 && <Changes changes={e.changes} />}
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <section aria-label={t("Differences")} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">
        
        {t("What changed from “{from}” to “{to}”", { from: fromLabel, to: toLabel })}
      </h3>
      {diff.identical ? (
        <p className="text-sm text-muted-foreground">{t("No differences in characters, skills or rules.")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {diff.rules.length > 0 && (
            <div>
              <h4 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("Rules")}</h4>
              <div className="rounded-md border border-border bg-background p-2">
                <Changes changes={diff.rules} />
              </div>
            </div>
          )}
          {block(t("Characters"), diff.characters)}
          {block(t("Skills"), diff.skills)}
        </div>
      )}
    </section>
  );
}

function AbTest({
  project,
  from,
  to,
}: {
  project: Project;
  from: { label: string; data: Pick<VersionSnapshot, "characters">; snapshot?: VersionSnapshot };
  to: { label: string; data: Pick<VersionSnapshot, "characters">; snapshot?: VersionSnapshot };
}) {
  const id = useId();
  const startDuel = useAppStore((s) => s.startDuel);
  const activeJob = useAppStore((s) => s.activeJob);
  const common = from.data.characters.filter((c) => to.data.characters.some((d) => d.id === c.id));
  const [aId, setAId] = useState(common[0]?.id ?? "");
  const [bId, setBId] = useState(common[1]?.id ?? "");
  const [battles, setBattles] = useState<number>(1000);
  const [seed, setSeed] = useState(() => String(randomMasterSeed()));
  const [result, setResult] = useState<{ x: DuelRun; y: DuelRun } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const validA = common.some((c) => c.id === aId) ? aId : (common[0]?.id ?? "");
  const validB = common.some((c) => c.id === bId) ? bId : (common[1]?.id ?? "");

  async function run() {
    if (!/^\d+$/.test(seed.trim())) return setErrors([t("Master seed must be a whole number.")]);
    const base = { aId: validA, bId: validB, battles, masterSeed: normalizeSeed(Number(seed)), skillsReadyAtStart: true };
    const req = (v: typeof from) => (v.snapshot ? { ...base, source: { snapshotId: v.snapshot.id, label: v.snapshot.label, project: snapshotAsProject(project, v.snapshot) } } : base);
    setErrors([]);
    setResult(null);
    const r1 = startDuel(req(from));
    if (!r1.ok) return setErrors([`${from.label}: `, ...r1.errors]);
    const x = await r1.value;
    if (!x.isComplete) return toast.warning(t("A/B test cancelled during version A."));
    const r2 = startDuel(req(to));
    if (!r2.ok) return setErrors([`${to.label}: `, ...r2.errors]);
    const y = await r2.value;
    setResult({ x, y });
    if (!y.isComplete) toast.warning(t("Version B was cancelled — its results are incomplete."));
  }

  const charOptions = common.map((c) => (
    <SelectItem key={c.id} value={c.id}>
      {c.name}
    </SelectItem>
  ));

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        
        {t("A/B test: same matchup, same seed, both versions")}
      </h3>
      {common.length < 2 ? (
        <p className="text-sm text-muted-foreground">{t("These versions share fewer than two characters, so there is no common matchup to test.")}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-a`} className="text-xs text-muted-foreground">{t("Side A")}</Label>
              <Select value={validA} onValueChange={setAId}>
                <SelectTrigger id={`${id}-a`} className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>{charOptions}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-b`} className="text-xs text-muted-foreground">{t("Side B")}</Label>
              <Select value={validB} onValueChange={setBId}>
                <SelectTrigger id={`${id}-b`} className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>{charOptions}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-n`} className="text-xs text-muted-foreground">{t("Battles per version")}</Label>
              <Select value={String(battles)} onValueChange={(v) => setBattles(Number(v))}>
                <SelectTrigger id={`${id}-n`} className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BATTLE_COUNTS.map((n) => (
                    <SelectItem key={n} value={String(n)}>{n.toLocaleString()}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-seed`} className="text-xs text-muted-foreground">{t("Master seed (shared)")}</Label>
              <div className="flex gap-1">
                <Input id={`${id}-seed`} value={seed} onChange={(e) => setSeed(e.target.value)} className="w-32 tabular-nums" inputMode="numeric" />
                <Button type="button" variant="outline" size="icon" aria-label={t("New random seed")} onClick={() => setSeed(String(randomMasterSeed()))}>
                  <Dices aria-hidden />
                </Button>
              </div>
            </div>
            <Button onClick={() => void run()} disabled={!!activeJob}>
              <Play aria-hidden /> {activeJob ? t("Running {completed} / {requested}…", { completed: activeJob.completed.toLocaleString(), requested: activeJob.requested.toLocaleString() }) : t("Run A/B")}
            </Button>
          </div>
          {errors.length > 0 && (
            <p role="alert" className="text-sm text-destructive">
              {errors.join(" ")}
            </p>
          )}
          {result && <CompareRuns x={result.x} y={result.y} xTitle={`A · ${from.label}`} yTitle={`B · ${to.label}`} />}
        </>
      )}
    </section>
  );
}
