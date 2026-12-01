import { FileDown } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { toUnityExport, unityFileName } from "@/engine/unityExport";
import { downloadText } from "@/lib/download";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { PageHeader } from "@/components/common/states";
import type { CombatRules, DamageFormula, Range } from "@/domain/types";
import { issuesByField, validateBalance, validateRules } from "@/domain/validation";
import { cn } from "@/lib/utils";
import { useAppStore, useProject } from "@/store/context";
import { currentLang, t, tx } from "@/i18n";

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
  const errs = issuesByField(validateRules(rules), currentLang());
  const set = (patch: Partial<CombatRules>) => void updateRules(patch);
  const sampleDefs = [0, 20, 50, 100, 200];

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={t("Project Settings")} description={t("Project details, combat rules used by every simulation, and optional balance targets.")} />
      <div className="flex max-w-4xl flex-col gap-8 p-6">
        <section aria-labelledby="details-h" className="flex flex-col gap-3">
          <h2 id="details-h" className="text-sm font-semibold">
            
            {t("Details")}
          </h2>
          <TextField
            label={t("Project name")}
            value={project.name}
            errors={project.name.trim() ? [] : [t("Name is required.")]}
            onCommit={(name) => void updateProjectMeta({ name })}
          />
          <TextAreaField label={t("Description")} value={project.description} onCommit={(description) => void updateProjectMeta({ description })} />
        </section>

        <section aria-labelledby="formula-h" className="flex flex-col gap-3">
          <h2 id="formula-h" className="text-sm font-semibold">
            
            {t("Damage formula")}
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
                    {tx(f.name)}
                    {checked && <span className="ml-auto text-xs text-brand-text">{t("Selected")}</span>}
                  </span>
                  <code className="rounded bg-muted px-2 py-1 text-xs">{tx(f.formula)}</code>
                  <span className="text-sm text-muted-foreground">{tx(f.note)}</span>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NumberField
              label={t("K (ratio formula)")}
              value={rules.ratioK}
              onCommit={(ratioK) => set({ ratioK })}
              errors={errs.ratioK ?? []}
              hint={rules.damageFormula === "ratio" ? t("Defense = K halves damage.") : t("Only used by the ratio formula.")}
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <caption className="px-3 pt-3 text-left text-xs text-muted-foreground">
                
                {t("Preview: one hit with attack 100 and multiplier 1.0 (basic attack), before crits, using the selected formula.")}
              </caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="row" className="px-3 py-2 text-left font-medium">{t("Defense")}</th>
                  {sampleDefs.map((d) => (
                    <th key={d} scope="col" className="px-3 py-2 text-right font-medium tabular-nums">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="px-3 py-2 text-left font-medium">{t("Damage")}</th>
                  {sampleDefs.map((d) => (
                    <td key={d} className="px-3 py-2 text-right tabular-nums">{Math.round(previewDamage(rules, 100, 1, d) * 10) / 10}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <BalanceTargetsSection />

        <section aria-labelledby="unity-h" className="flex flex-col gap-2">
          <h2 id="unity-h" className="text-sm font-semibold">
            
            {t("Export for Unity")} <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">{t("Preview")}</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            
            {t("JSON shaped for Unity's JsonUtility (characters with base and effective stats, skills, items, encounters, rules). Matching C# classes are in")}{" "}
            <code className="rounded bg-muted px-1 text-xs">{t("docs/unity/GdsData.cs")}</code> {t("in the project repository; they have not been tested inside Unity yet. The regular project export (top bar) stays the format for re-importing here.")}
          </p>
          <div>
            <Button variant="outline" size="sm" onClick={() => downloadText(unityFileName(project), JSON.stringify(toUnityExport(project), null, 2), "application/json")}>
              <FileDown aria-hidden /> {t("Export for Unity")}
            </Button>
          </div>
        </section>

        <section aria-labelledby="limits-h" className="flex flex-col gap-3">
          <h2 id="limits-h" className="text-sm font-semibold">
            
            {t("Battle limits")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("Prevent endless battles. A battle that hits either limit will be recorded as a draw, with the reason.")}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NumberField label={t("Max battle time (s)")} value={rules.maxBattleTime} onCommit={(maxBattleTime) => set({ maxBattleTime })} errors={errs.maxBattleTime ?? []} suffix="s" />
            <NumberField label={t("Max events")} value={rules.maxEvents} onCommit={(maxEvents) => set({ maxEvents })} errors={errs.maxEvents ?? []} />
          </div>
        </section>
      </div>
    </div>
  );
}

/** Project-wide balance targets. All optional and unset by default — 50% is never assumed. */
function BalanceTargetsSection() {
  const project = useProject();
  const updateBalance = useAppStore((s) => s.updateBalance);
  const b = project.balance;
  const errs = issuesByField(validateBalance(b), currentLang());
  const toggle = (label: string, on: boolean, setOn: (v: boolean) => void) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4 accent-[var(--brand)]" />
      {label}
    </label>
  );
  const pctRange = (r: Range, field: "winRate", onChange: (r: Range) => void) => (
    <div className="grid grid-cols-2 gap-3 pl-6">
      <NumberField label={t("Min (%)")} value={Math.round(r.min * 1000) / 10} onCommit={(v) => onChange({ ...r, min: v / 100 })} errors={errs[field] ?? []} />
      <NumberField label={t("Max (%)")} value={Math.round(r.max * 1000) / 10} onCommit={(v) => onChange({ ...r, max: v / 100 })} />
    </div>
  );
  return (
    <section aria-labelledby="balance-h" className="flex flex-col gap-3">
      <h2 id="balance-h" className="text-sm font-semibold">
        
        {t("Balance targets")}
      </h2>
      <p className="text-sm text-muted-foreground">
        
        {t("Optional. Analytics only gives balance hints against targets you set here or per matchup — nothing is assumed (50% is not treated as optimal, since some matchups are meant to be counters). Matchup-specific targets are set from the Analytics page and override the default.")}
      </p>
      {toggle(t("Default win-rate target for side A"), b.winRate !== null, (on) => void updateBalance({ winRate: on ? { min: 0.45, max: 0.55 } : null }))}
      {b.winRate && pctRange(b.winRate, "winRate", (winRate) => void updateBalance({ winRate }))}
      {toggle(t("Maximum draw rate"), b.maxDrawRate !== null, (on) => void updateBalance({ maxDrawRate: on ? 0.05 : null }))}
      {b.maxDrawRate !== null && (
        <div className="grid grid-cols-2 gap-3 pl-6">
          <NumberField label={t("Max draws (%)")} value={Math.round(b.maxDrawRate * 1000) / 10} onCommit={(v) => void updateBalance({ maxDrawRate: v / 100 })} errors={errs.maxDrawRate ?? []} />
        </div>
      )}
      {toggle(t("Mean battle duration"), b.durationS !== null, (on) => void updateBalance({ durationS: on ? { min: 8, max: 30 } : null }))}
      {b.durationS && (
        <div className="grid grid-cols-2 gap-3 pl-6">
          <NumberField label={t("Min (s)")} value={b.durationS.min} onCommit={(v) => void updateBalance({ durationS: { ...b.durationS!, min: v } })} errors={errs.durationS ?? []} suffix="s" />
          <NumberField label={t("Max (s)")} value={b.durationS.max} onCommit={(v) => void updateBalance({ durationS: { ...b.durationS!, max: v } })} suffix="s" />
        </div>
      )}
      {b.matchups.length > 0 && (
        <div className="rounded-md border border-border bg-card p-3 text-sm">
          <p className="mb-1 font-medium">{t("Matchup targets ({n})", { n: b.matchups.length })}</p>
          <ul className="flex flex-col gap-0.5 text-muted-foreground">
            {b.matchups.map((m) => {
              const name = (id: string) => project.characters.find((c) => c.id === id)?.name ?? "?";
              return (
                <li key={`${m.aId}-${m.bId}`}>
                  {name(m.aId)} {t("vs")} {name(m.bId)}: {Math.round(m.winRate.min * 100)}–{Math.round(m.winRate.max * 100)}%{m.note ? ` — ${m.note}` : ""}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
