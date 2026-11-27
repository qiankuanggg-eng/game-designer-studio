import { useId } from "react";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { PageHeader } from "@/components/common/states";
import type { CombatRules, DamageFormula } from "@/domain/types";
import { issuesByField, validateRules } from "@/domain/validation";
import { cn } from "@/lib/utils";
import { useAppStore, useProject } from "@/store/context";

/** Preview only — the real engine (M2) owns the authoritative calculation. */
function previewDamage(rules: CombatRules, attack: number, multiplier: number, defense: number): number {
  const raw = attack * multiplier;
  const k = rules.ratioK > 0 ? rules.ratioK : 100;
  return Math.max(1, rules.damageFormula === "subtractive" ? raw - defense : (raw * k) / (k + defense));
}

const FORMULAS: { id: DamageFormula; name: string; formula: string; note: string }[] = [
  {
    id: "subtractive",
    name: "Subtractive",
    formula: "max(1, attack × multiplier − defense)",
    note: "Defense removes a flat amount from every hit. Many small hits suffer most; big hits punch through. Can create sharp counters and cliffs.",
  },
  {
    id: "ratio",
    name: "Ratio",
    formula: "max(1, attack × multiplier × K / (K + defense))",
    note: "Defense removes a percentage. Defense equal to K halves damage. Smooth, no cliffs; hit size doesn't matter.",
  },
];

export function SettingsView() {
  const project = useProject();
  const { updateRules, updateProjectMeta } = useAppStore((s) => s);
  const radioName = useId();
  const rules = project.rules;
  const errs = issuesByField(validateRules(rules));
  const set = (patch: Partial<CombatRules>) => void updateRules(patch);
  const sampleDefs = [0, 20, 50, 100, 200];

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title="Project Settings" description="Project details and combat rules. Rules are stored now and used by the Combat Lab (M2)." />
      <div className="flex max-w-4xl flex-col gap-8 p-6">
        <section aria-labelledby="details-h" className="flex flex-col gap-3">
          <h2 id="details-h" className="text-sm font-semibold">
            Details
          </h2>
          <TextField
            label="Project name"
            value={project.name}
            errors={project.name.trim() ? [] : ["Name is required."]}
            onCommit={(name) => void updateProjectMeta({ name })}
          />
          <TextAreaField label="Description" value={project.description} onCommit={(description) => void updateProjectMeta({ description })} />
        </section>

        <section aria-labelledby="formula-h" className="flex flex-col gap-3">
          <h2 id="formula-h" className="text-sm font-semibold">
            Damage formula
          </h2>
          <div role="radiogroup" aria-labelledby="formula-h" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {FORMULAS.map((f) => {
              const checked = rules.damageFormula === f.id;
              return (
                <label
                  key={f.id}
                  className={cn("flex cursor-pointer flex-col gap-2 rounded-lg border bg-card p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring", checked ? "border-brand" : "border-border hover:border-muted-foreground")}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <input type="radio" name={radioName} value={f.id} checked={checked} onChange={() => set({ damageFormula: f.id })} className="size-4 accent-[var(--brand)]" />
                    {f.name}
                    {checked && <span className="ml-auto text-xs text-brand-text">Selected</span>}
                  </span>
                  <code className="rounded bg-muted px-2 py-1 text-xs">{f.formula}</code>
                  <span className="text-sm text-muted-foreground">{f.note}</span>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NumberField
              label="K (ratio formula)"
              value={rules.ratioK}
              onCommit={(ratioK) => set({ ratioK })}
              errors={errs.ratioK ?? []}
              hint={rules.damageFormula === "ratio" ? "Defense = K halves damage." : "Only used by the ratio formula."}
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <caption className="px-3 pt-3 text-left text-xs text-muted-foreground">
                Preview: one hit with attack 100 and multiplier 1.0 (basic attack), before crits, using the selected formula.
              </caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="row" className="px-3 py-2 text-left font-medium">Defense</th>
                  {sampleDefs.map((d) => (
                    <th key={d} scope="col" className="px-3 py-2 text-right font-medium tabular-nums">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="px-3 py-2 text-left font-medium">Damage</th>
                  {sampleDefs.map((d) => (
                    <td key={d} className="px-3 py-2 text-right tabular-nums">{Math.round(previewDamage(rules, 100, 1, d) * 10) / 10}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="limits-h" className="flex flex-col gap-3">
          <h2 id="limits-h" className="text-sm font-semibold">
            Battle limits
          </h2>
          <p className="text-sm text-muted-foreground">Prevent endless battles. A battle that hits either limit will be recorded as a draw, with the reason.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NumberField label="Max battle time (s)" value={rules.maxBattleTime} onCommit={(maxBattleTime) => set({ maxBattleTime })} errors={errs.maxBattleTime ?? []} suffix="s" />
            <NumberField label="Max events" value={rules.maxEvents} onCommit={(maxEvents) => set({ maxEvents })} errors={errs.maxEvents ?? []} />
          </div>
        </section>
      </div>
    </div>
  );
}
