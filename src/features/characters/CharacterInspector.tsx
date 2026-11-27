import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { navigate, routeHref } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { findCharacterEncounterRefs } from "@/domain/operations";
import { STAT_KEYS, type Character } from "@/domain/types";
import { effectiveStats } from "@/engine/resolve";
import { modsSummary, STAT_LABEL } from "@/features/equipment/EquipmentView";
import { issuesByField, validateCharacter } from "@/domain/validation";
import { cn } from "@/lib/utils";
import { useAppStore, useProject } from "@/store/context";

export function CharacterInspector({ character: c }: { character: Character }) {
  const project = useProject();
  const { updateCharacter, duplicateCharacter, deleteCharacter } = useAppStore((s) => s);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const skillIds = useMemo(() => new Set(project.skills.map((s) => s.id)), [project.skills]);
  const errs = issuesByField(validateCharacter(c, skillIds));
  const e = (f: string) => errs[f] ?? [];
  const set = (patch: Partial<Omit<Character, "id">>) => {
    const r = updateCharacter(c.id, patch);
    if (!r.ok) toast.error(r.errors.join(" "));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          <span className="sr-only">Inspector: </span>
          {c.name || "Unnamed character"}
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Duplicate ${c.name}`}
          title="Duplicate"
          onClick={() => {
            const r = duplicateCharacter(c.id);
            if (r.ok) {
              navigate({ view: "characters", id: r.value }, { replace: true });
              toast.success(`Duplicated "${c.name}".`);
            }
          }}
        >
          <Copy aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} title="Delete" onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden className="text-destructive" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="sr-only">Identity</legend>
          <TextField className="col-span-2" label="Name" value={c.name} onCommit={(name) => set({ name })} errors={e("name")} />
          <TextField label="Class" value={c.class} onCommit={(v) => set({ class: v })} />
          <NumberField label="Level" value={c.level} onCommit={(level) => set({ level })} errors={e("level")} />
        </fieldset>

        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Combat stats</legend>
          <NumberField label="HP" value={c.hp} onCommit={(hp) => set({ hp })} errors={e("hp")} />
          <NumberField label="Attack interval (s)" value={c.attackInterval} onCommit={(attackInterval) => set({ attackInterval })} errors={e("attackInterval")} suffix="s" />
          <NumberField label="Attack" value={c.attack} onCommit={(attack) => set({ attack })} errors={e("attack")} />
          <NumberField label="Defense" value={c.defense} onCommit={(defense) => set({ defense })} errors={e("defense")} />
          <NumberField label="Crit chance (0–1)" value={c.critChance} onCommit={(critChance) => set({ critChance })} errors={e("critChance")} hint={`= ${Math.round(c.critChance * 1000) / 10}%`} />
          <NumberField label="Crit multiplier" value={c.critMultiplier} onCommit={(critMultiplier) => set({ critMultiplier })} errors={e("critMultiplier")} suffix="×" />
        </fieldset>

        <SkillPriority character={c} errors={errs} />

        <EquipmentSection character={c} />

        <TextAreaField label="Notes" value={c.notes} onCommit={(notes) => set({ notes })} rows={4} />
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${c.name || "Unnamed character"}"?`}
        description={<DeleteCharacterDescription character={c} />}
        confirmLabel="Delete character"
        onConfirm={() => {
          const r = deleteCharacter(c.id);
          if (r.ok) {
            toast.success(`Deleted "${c.name}".`);
            navigate({ view: "characters" }, { replace: true });
          }
          setConfirmDelete(false);
        }}
      />
    </div>
  );
}

/**
 * Ordered skill list. Order = cast priority (1 = tried first when off cooldown).
 * Reorder with the up/down buttons (keyboard accessible) or by dragging.
 */
function SkillPriority({ character: c, errors }: { character: Character; errors: Record<string, string[]> }) {
  const project = useProject();
  const { assignSkill, unassignSkill, moveSkill } = useAppStore((s) => s);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const byId = new Map(project.skills.map((s) => [s.id, s]));
  const available = project.skills.filter((s) => !c.skillIds.includes(s.id));

  const move = (from: number, to: number) => {
    const r = moveSkill(c.id, from, to);
    if (r.ok) setAnnounce(`${byId.get(c.skillIds[from]!)?.name ?? "Skill"} moved to priority ${to + 1} of ${c.skillIds.length}.`);
  };

  return (
    <section aria-labelledby="skills-heading" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h3 id="skills-heading" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Skills · cast priority
        </h3>
        <span className="text-xs text-muted-foreground">1 = tried first</span>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {c.skillIds.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">No skills assigned. This character only uses basic attacks.</p>
      ) : (
        <ol className="flex flex-col gap-1" aria-label={`Skill priority for ${c.name}`}>
          {c.skillIds.map((sid, i) => {
            const skill = byId.get(sid);
            const err = errors[`skillIds.${i}`];
            return (
              <li
                key={sid}
                draggable
                onDragStart={(ev) => {
                  setDragFrom(i);
                  ev.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(ev) => {
                  if (dragFrom !== null) ev.preventDefault();
                }}
                onDrop={(ev) => {
                  ev.preventDefault();
                  if (dragFrom !== null && dragFrom !== i) move(dragFrom, i);
                  setDragFrom(null);
                }}
                onDragEnd={() => setDragFrom(null)}
                data-testid="assigned-skill"
                className={cn("flex items-center gap-1.5 rounded-md border border-border bg-background py-1 pr-1 pl-1.5 text-sm", dragFrom === i && "opacity-50")}
              >
                <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
                <span className="grid size-5 shrink-0 place-items-center rounded bg-muted text-xs tabular-nums" aria-label={`Priority ${i + 1}`}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {skill ? (
                    <a href={routeHref({ view: "skills", id: sid })} className="underline-offset-2 hover:underline">
                      {skill.name || "Unnamed skill"}
                    </a>
                  ) : (
                    <span className="text-destructive">Missing skill</span>
                  )}
                  {skill && <span className="ml-1.5 text-xs text-muted-foreground">CD {skill.cooldown}s</span>}
                  {err && <span className="block text-xs text-destructive">{err.join(" ")}</span>}
                </span>
                <Button variant="ghost" size="icon-xs" disabled={i === 0} aria-label={`Move ${skill?.name ?? "skill"} up`} onClick={() => move(i, i - 1)}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button variant="ghost" size="icon-xs" disabled={i === c.skillIds.length - 1} aria-label={`Move ${skill?.name ?? "skill"} down`} onClick={() => move(i, i + 1)}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Remove ${skill?.name ?? "skill"} from ${c.name}`} onClick={() => unassignSkill(c.id, sid)}>
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ol>
      )}
      {project.skills.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No skills in this project yet. <a className="text-brand-text underline" href={routeHref({ view: "skills" })}>Create one in Skills</a>.
        </p>
      ) : available.length > 0 ? (
        <Select
          value=""
          onValueChange={(sid) => {
            const r = assignSkill(c.id, sid);
            if (r.ok) setAnnounce(`${byId.get(sid)?.name ?? "Skill"} added at priority ${c.skillIds.length + 1}.`);
            else toast.error(r.errors.join(" "));
          }}
        >
          <SelectTrigger aria-label="Add a skill" className="w-full">
            <span className="flex items-center gap-1.5 text-placeholder">
              <Plus className="size-4" aria-hidden />
              <SelectValue placeholder="Add skill…" />
            </span>
          </SelectTrigger>
          <SelectContent>
            {available.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name || "Unnamed skill"} · CD {s.cooldown}s
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <p className="text-xs text-muted-foreground">All skills in this project are assigned.</p>
      )}
    </section>
  );
}

function DeleteCharacterDescription({ character: c }: { character: Character }) {
  const project = useProject();
  const refs = findCharacterEncounterRefs(project, c.id);
  return (
    <div className="space-y-2">
      <p>The character is removed from this project. Its skills and items are kept.</p>
      {refs.length > 0 && (
        <>
          <p>It is used in these encounters:</p>
          <ul className="list-disc pl-5 text-foreground">
            {refs.map((r) => (
              <li key={r.encounterId}>
                {r.name}: {[r.asHero && "hero (the encounter will need a new hero)", r.waves && `enemy in ${r.waves} wave${r.waves === 1 ? "" : "s"} (removed from them)`].filter(Boolean).join("; ")}
              </li>
            ))}
          </ul>
        </>
      )}
      <p>This cannot be undone.</p>
    </div>
  );
}

function EquipmentSection({ character: c }: { character: Character }) {
  const project = useProject();
  const { equipItem, unequipItem } = useAppStore((s) => s);
  const items = new Map(project.items.map((i) => [i.id, i]));
  const available = project.items.filter((i) => !c.equipmentIds.includes(i.id));
  const eff = effectiveStats(c, project);
  const changed = STAT_KEYS.filter((k) => eff[k] !== c[k]);
  const fmt = (k: (typeof STAT_KEYS)[number], v: number) => (k === "critChance" ? `${Math.round(v * 1000) / 10}%` : String(Math.round(v * 1000) / 1000));

  return (
    <section aria-labelledby="equip-heading" className="flex flex-col gap-2">
      <h3 id="equip-heading" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Equipment
      </h3>
      {c.equipmentIds.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing equipped.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {c.equipmentIds.map((id) => {
            const it = items.get(id);
            return (
              <li key={id} data-testid="equipped-item" className="flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1 text-sm">
                <span className="min-w-0 flex-1">
                  <a href={routeHref({ view: "equipment", id })} className="font-medium underline-offset-2 hover:underline">
                    {it?.name ?? "Missing item"}
                  </a>
                  {it && <span className="block text-xs text-muted-foreground">{modsSummary(it.mods)}</span>}
                </span>
                <Button variant="ghost" size="icon-xs" aria-label={`Unequip ${it?.name ?? "item"}`} onClick={() => unequipItem(c.id, id)}>
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {project.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No items in this project. <a className="text-brand-text underline" href={routeHref({ view: "equipment" })}>Create one in Equipment</a>.
        </p>
      ) : available.length > 0 ? (
        <Select value="" onValueChange={(id) => { const r = equipItem(c.id, id); if (!r.ok) toast.error(r.errors.join(" ")); }}>
          <SelectTrigger aria-label="Equip an item" className="w-full">
            <span className="flex items-center gap-1.5 text-placeholder">
              <Plus className="size-4" aria-hidden />
              <SelectValue placeholder="Equip item…" />
            </span>
          </SelectTrigger>
          <SelectContent>
            {available.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.name} · {modsSummary(i.mods)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {changed.length > 0 && (
        <div className="rounded-md border border-border bg-background p-2 text-xs" aria-label="Effective stats with equipment">
          <p className="mb-1 font-medium">Effective stats used in simulations</p>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
            {changed.map((k) => (
              <li key={k}>
                {STAT_LABEL[k]}: {fmt(k, c[k])} → <strong>{fmt(k, eff[k])}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
