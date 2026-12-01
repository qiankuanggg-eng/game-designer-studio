import { Copy, Plus, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { navigate, routeHref } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { Button } from "@/components/ui/button";
import { findSkillReferences } from "@/domain/operations";
import type { Effect, EffectType, Skill } from "@/domain/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { issuesByField, validateSkill } from "@/domain/validation";
import { useAppStore, useProject } from "@/store/context";
import { currentLang, t, tx } from "@/i18n";

const EFFECT_INFO: Record<EffectType, { label: string; help: string; create: () => Effect }> = {
  damage: { label: "Damage", help: "attack × multiplier, reduced by defense (project formula).", create: () => ({ type: "damage", multiplier: 1 }) },
  trueDamage: { label: "True damage", help: "attack × multiplier, ignores defense entirely.", create: () => ({ type: "trueDamage", multiplier: 0.5 }) },
  armorBreak: {
    label: "Armor break",
    help: "Lowers the target's defense for a while. Re-using this skill refreshes it; breaks from different skills add up.",
    create: () => ({ type: "armorBreak", amount: 20, duration: 4 }),
  },
};

export function SkillInspector({ skill: s }: { skill: Skill }) {
  const project = useProject();
  const { updateSkill, duplicateSkill, deleteSkill } = useAppStore((st) => st);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const critId = useId();
  const errs = issuesByField(validateSkill(s), currentLang());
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
          <span className="sr-only">{t("Inspector:")} </span>
          {s.name || t("Unnamed skill")}
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("Duplicate {name}", { name: s.name })}
          title={t("Duplicate")}
          onClick={() => {
            const r = duplicateSkill(s.id);
            if (r.ok) {
              navigate({ view: "skills", id: r.value }, { replace: true });
              toast.success(t("Duplicated \"{name}\".", { name: s.name }));
            }
          }}
        >
          <Copy aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={t("Delete {name}", { name: s.name })} title={t("Delete")} onClick={() => setConfirmDelete(true)}>
          <Trash2 aria-hidden className="text-destructive" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="flex flex-col gap-3">
          <TextField label={t("Name")} value={s.name} onCommit={(name) => set({ name })} errors={errs.name ?? []} />
          <TextAreaField label={t("Description")} value={s.description} onCommit={(description) => set({ description })} rows={2} />
          <div className="grid grid-cols-2 items-end gap-3">
            <NumberField label={t("Cooldown (s)")} value={s.cooldown} onCommit={(cooldown) => set({ cooldown })} errors={errs.cooldown ?? []} suffix="s" hint={t("0 = every attack")} />
            <label htmlFor={critId} className="flex h-8 items-center gap-2 text-sm">
              <input id={critId} type="checkbox" checked={s.canCrit} onChange={(e) => set({ canCrit: e.target.checked })} className="size-4 accent-[var(--brand)]" />
              
              {t("Can crit")}
            </label>
          </div>
        </div>

        <section aria-labelledby="effects-heading" className="flex flex-col gap-2">
          <h3 id="effects-heading" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            
            {t("Effects")}
          </h3>
          {(errs.effects ?? []).map((m) => (
            <p key={m} className="text-xs text-destructive">
              {m}
            </p>
          ))}
          <ol className="flex flex-col gap-2">
            {s.effects.map((effect, i) => (
              <li key={i} className="rounded-md border border-border bg-background p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {i + 1}. {tx(EFFECT_INFO[effect.type].label)}
                  </span>
                  <Button variant="ghost" size="icon-xs" aria-label={t("Remove effect {n}", { n: i + 1 })} onClick={() => set({ effects: s.effects.filter((_, j) => j !== i) })}>
                    <X aria-hidden />
                  </Button>
                </div>
                <p className="mb-2 text-xs text-muted-foreground">{tx(EFFECT_INFO[effect.type].help)}</p>
                {(effect.type === "damage" || effect.type === "trueDamage") && (
                  <NumberField
                    label={t("Multiplier (× attack)")}
                    value={effect.multiplier}
                    onCommit={(multiplier) => setEffect(i, { ...effect, multiplier })}
                    errors={errs[`effects.${i}.multiplier`] ?? []}
                    suffix="×"
                  />
                )}
                {effect.type === "armorBreak" && (
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField label={t("Defense removed")} value={effect.amount} onCommit={(amount) => setEffect(i, { ...effect, amount })} errors={errs[`effects.${i}.amount`] ?? []} />
                    <NumberField label={t("Duration (s)")} value={effect.duration} onCommit={(duration) => setEffect(i, { ...effect, duration })} errors={errs[`effects.${i}.duration`] ?? []} suffix="s" />
                  </div>
                )}
              </li>
            ))}
          </ol>
          <Select value="" onValueChange={(t) => set({ effects: [...s.effects, EFFECT_INFO[t as EffectType].create()] })}>
            <SelectTrigger size="sm" aria-label={t("Add an effect")} className="w-full">
              <span className="flex items-center gap-1.5 text-placeholder">
                <Plus className="size-4" aria-hidden />
                <SelectValue placeholder={t("Add effect…")} />
              </span>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(EFFECT_INFO) as EffectType[]).map((t) => (
                <SelectItem key={t} value={t}>
                  {tx(EFFECT_INFO[t].label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t("Effects resolve in order. A crit multiplies the total damage of the action (not armor break). DoT, buffs, dodge and resource costs are planned.")}</p>
        </section>

        <section aria-labelledby="usedby-heading" className="flex flex-col gap-2">
          <h3 id="usedby-heading" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            
            {t("Used by")}
          </h3>
          {refs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Not assigned to any character.")}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {refs.map((r) => (
                <li key={r.characterId}>
                  <a className="underline-offset-2 hover:underline" href={routeHref({ view: "characters", id: r.characterId })}>
                    {r.characterName}
                  </a>{" "}
                  <span className="text-xs text-muted-foreground">{t("priority")} {r.priority + 1}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("Delete \"{v}\"?", { v: s.name || t("Unnamed skill") })}
        description={
          refs.length === 0 ? (
            t("The skill is removed from this project. This cannot be undone.")
          ) : (
            <div className="space-y-2">
              <p>
                
                {refs.length === 1 ? t("This skill is used by 1 character:") : t("This skill is used by {n} characters:", { n: refs.length })}
              </p>
              <ul className="list-disc pl-5 text-foreground" data-testid="delete-refs">
                {refs.map((r) => (
                  <li key={r.characterId}>
                    {r.characterName} <span className="text-muted-foreground">{t("(priority {n})", { n: r.priority + 1 })}</span>
                  </li>
                ))}
              </ul>
              <p>{t("Deleting it also removes it from their skill lists. This cannot be undone.")}</p>
            </div>
          )
        }
        confirmLabel={refs.length === 0 ? t("Delete skill") : t("Remove from characters & delete")}
        onConfirm={() => {
          const r = deleteSkill(s.id, { removeReferences: refs.length > 0 });
          if (r.ok) {
            toast.success(t("Deleted \"{name}\".", { name: s.name }));
            navigate({ view: "skills" }, { replace: true });
          } else toast.error(r.errors.join(" "));
          setConfirmDelete(false);
        }}
      />
    </div>
  );
}
