import { Copy, Plus, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { navigate, routeHref } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { Button } from "@/components/ui/button";
import { findSkillReferences } from "@/domain/operations";
import type { Effect, Skill } from "@/domain/types";
import { issuesByField, validateSkill } from "@/domain/validation";
import { useAppStore, useProject } from "@/store/context";

export function SkillInspector({ skill: s }: { skill: Skill }) {
  const project = useProject();
  const { updateSkill, duplicateSkill, deleteSkill } = useAppStore((st) => st);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const critId = useId();
  const errs = issuesByField(validateSkill(s));
  const refs = findSkillReferences(project, s.id);
  const set = (patch: Partial<Omit<Skill, "id">>) => {
    const r = updateSkill(s.id, patch);
    if (!r.ok) toast.error(r.errors.join(" "));
  };
  const setEffect = (i: number, effect: Effect) => set({ effects: s.effects.map((e, j) => (j === i ? effect : e)) });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          <span className="sr-only">Inspector: </span>
          {s.name || "Unnamed skill"}
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Duplicate ${s.name}`}
          title="Duplicate"
          onClick={() => {
            const r = duplicateSkill(s.id);
            if (r.ok) {
              navigate({ view: "skills", id: r.value }, { replace: true });
              toast.success(`Duplicated "${s.name}".`);
            }
          }}
        >
          <Copy aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${s.name}`} title="Delete" onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden className="text-destructive" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="flex flex-col gap-3">
          <TextField label="Name" value={s.name} onCommit={(name) => set({ name })} errors={errs.name ?? []} />
          <TextAreaField label="Description" value={s.description} onCommit={(description) => set({ description })} rows={2} />
          <div className="grid grid-cols-2 items-end gap-3">
            <NumberField label="Cooldown (s)" value={s.cooldown} onCommit={(cooldown) => set({ cooldown })} errors={errs.cooldown ?? []} suffix="s" hint="0 = every attack" />
            <label htmlFor={critId} className="flex h-8 items-center gap-2 text-sm">
              <input id={critId} type="checkbox" checked={s.canCrit} onChange={(e) => set({ canCrit: e.target.checked })} className="size-4 accent-[var(--brand)]" />
              Can crit
            </label>
          </div>
        </div>

        <section aria-labelledby="effects-heading" className="flex flex-col gap-2">
          <h3 id="effects-heading" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Effects
          </h3>
          {(errs.effects ?? []).map((m) => (
            <p key={m} className="text-xs text-destructive">
              {m}
            </p>
          ))}
          <ol className="flex flex-col gap-2">
            {s.effects.map((effect, i) => (
              <li key={i} className="rounded-md border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {i + 1}. {effect.type === "damage" ? "Damage" : effect.type}
                  </span>
                  <Button variant="ghost" size="icon-xs" aria-label={`Remove effect ${i + 1}`} onClick={() => set({ effects: s.effects.filter((_, j) => j !== i) })}>
                    <X aria-hidden />
                  </Button>
                </div>
                {effect.type === "damage" && (
                  <NumberField
                    label="Multiplier (× attack)"
                    value={effect.multiplier}
                    onCommit={(multiplier) => setEffect(i, { ...effect, multiplier })}
                    errors={errs[`effects.${i}.multiplier`] ?? []}
                    suffix="×"
                  />
                )}
              </li>
            ))}
          </ol>
          <Button variant="outline" size="sm" onClick={() => set({ effects: [...s.effects, { type: "damage", multiplier: 1 }] })}>
            <Plus aria-hidden /> Add damage effect
          </Button>
          <p className="text-xs text-muted-foreground">Damage is the only effect type in M1. DoT, buffs, dodge, armor break and resource costs are planned.</p>
        </section>

        <section aria-labelledby="usedby-heading" className="flex flex-col gap-2">
          <h3 id="usedby-heading" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Used by
          </h3>
          {refs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Not assigned to any character.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {refs.map((r) => (
                <li key={r.characterId}>
                  <a className="underline-offset-2 hover:underline" href={routeHref({ view: "characters", id: r.characterId })}>
                    {r.characterName}
                  </a>{" "}
                  <span className="text-xs text-muted-foreground">priority {r.priority + 1}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete "${s.name || "Unnamed skill"}"?`}
        description={
          refs.length === 0 ? (
            "The skill is removed from this project. This cannot be undone."
          ) : (
            <div className="space-y-2">
              <p>
                This skill is used by {refs.length} character{refs.length === 1 ? "" : "s"}:
              </p>
              <ul className="list-disc pl-5 text-foreground" data-testid="delete-refs">
                {refs.map((r) => (
                  <li key={r.characterId}>
                    {r.characterName} <span className="text-muted-foreground">(priority {r.priority + 1})</span>
                  </li>
                ))}
              </ul>
              <p>Deleting it also removes it from their skill lists. This cannot be undone.</p>
            </div>
          )
        }
        confirmLabel={refs.length === 0 ? "Delete skill" : "Remove from characters & delete"}
        onConfirm={() => {
          const r = deleteSkill(s.id, { removeReferences: refs.length > 0 });
          if (r.ok) {
            toast.success(`Deleted "${s.name}".`);
            navigate({ view: "skills" }, { replace: true });
          } else toast.error(r.errors.join(" "));
          setConfirmDelete(false);
        }}
      />
    </div>
  );
}
