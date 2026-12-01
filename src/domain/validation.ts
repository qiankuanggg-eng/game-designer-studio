import { format, msg, type Lang, type Msg, type MsgKey } from "@/i18n/core";
import { STAT_KEYS, type BalanceTargets, type Character, type CombatRules, type Effect, type Encounter, type Id, type Item, type Project, type Range, type Skill } from "./types";

/**
 * Value-level validation. These rules produce *issues* shown inline next to
 * fields and counted on the Dashboard. They do not block saving: a designer
 * may be mid-edit. Structural problems (wrong types, dangling references,
 * duplicate IDs) are handled in `schema.ts` and do block import.
 */

export interface FieldIssue {
  /** Dot path relative to the entity, e.g. "hp" or "effects.0.multiplier". */
  field: string;
  /** English text (logs, import/engine errors, tests). */
  message: string;
  /** Translatable descriptor; the UI renders it in the current language. */
  msg: Msg;
}

const issue = (field: string, m: Msg): FieldIssue => ({ field, message: format(m, "en"), msg: m });
const L = (k: MsgKey): Msg => msg(k);

export type EntityKind = "character" | "skill" | "rules" | "balance" | "item" | "encounter";

export interface ProjectIssue extends FieldIssue {
  entity: EntityKind;
  /** Entity ID; undefined for rules. */
  entityId?: Id;
  entityName?: string;
}

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function checkNumber(
  issues: FieldIssue[],
  field: string,
  value: number,
  label: Msg,
  rule: "positive" | "nonNegative" | "probability" | "atLeastOne" | "positiveInteger" | "any",
): void {
  if (!isFiniteNumber(value)) {
    issues.push(issue(field, msg("{label} must be a finite number.", { label })));
    return;
  }
  switch (rule) {
    case "positive":
      if (value <= 0) issues.push(issue(field, msg("{label} must be greater than 0.", { label })));
      break;
    case "nonNegative":
      if (value < 0) issues.push(issue(field, msg("{label} cannot be negative.", { label })));
      break;
    case "probability":
      if (value < 0 || value > 1) issues.push(issue(field, msg("{label} must be between 0 and 1.", { label })));
      break;
    case "atLeastOne":
      if (value < 1) issues.push(issue(field, msg("{label} must be at least 1.", { label })));
      break;
    case "positiveInteger":
      if (!Number.isInteger(value) || value < 1) issues.push(issue(field, msg("{label} must be a whole number of at least 1.", { label })));
      break;
    case "any":
      break;
  }
}

export function validateEffect(effect: Effect, prefix: string): FieldIssue[] {
  const issues: FieldIssue[] = [];
  switch (effect.type) {
    case "damage":
      checkNumber(issues, `${prefix}.multiplier`, effect.multiplier, L("Damage multiplier"), "nonNegative");
      break;
    case "trueDamage":
      checkNumber(issues, `${prefix}.multiplier`, effect.multiplier, L("True damage multiplier"), "nonNegative");
      break;
    case "armorBreak":
      checkNumber(issues, `${prefix}.amount`, effect.amount, L("Armor break amount"), "nonNegative");
      checkNumber(issues, `${prefix}.duration`, effect.duration, L("Armor break duration"), "positive");
      break;
    default: {
      // Exhaustiveness guard: adding a new Effect member forces a case here.
      const never: never = effect;
      issues.push(issue(prefix, msg("Unknown effect type \"{type}\".", { type: String((never as { type?: unknown }).type) })));
    }
  }
  return issues;
}

export function validateSkill(skill: Skill): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (skill.name.trim() === "") issues.push(issue("name", msg("Name is required.")));
  checkNumber(issues, "cooldown", skill.cooldown, L("Cooldown"), "nonNegative");
  if (skill.effects.length === 0) issues.push(issue("effects", msg("Add at least one effect.")));
  skill.effects.forEach((e, i) => issues.push(...validateEffect(e, `effects.${i}`)));
  return issues;
}

/** `skillIds` are checked against the provided skill set when given. */
export function validateCharacter(character: Character, knownSkillIds?: ReadonlySet<Id>): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (character.name.trim() === "") issues.push(issue("name", msg("Name is required.")));
  checkNumber(issues, "level", character.level, L("Level"), "positiveInteger");
  checkNumber(issues, "hp", character.hp, L("HP"), "positive");
  checkNumber(issues, "attack", character.attack, L("Attack"), "nonNegative");
  checkNumber(issues, "defense", character.defense, L("Defense"), "nonNegative");
  checkNumber(issues, "attackInterval", character.attackInterval, L("Attack interval"), "positive");
  checkNumber(issues, "critChance", character.critChance, L("Crit chance"), "probability");
  checkNumber(issues, "critMultiplier", character.critMultiplier, L("Crit multiplier"), "atLeastOne");

  const seen = new Set<Id>();
  character.skillIds.forEach((sid, i) => {
    if (seen.has(sid)) issues.push(issue(`skillIds.${i}`, msg("Skill is assigned more than once.")));
    seen.add(sid);
    if (knownSkillIds && !knownSkillIds.has(sid))
      issues.push(issue(`skillIds.${i}`, msg("References a skill that no longer exists.")));
  });
  return issues;
}

export function validateRules(rules: CombatRules): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (rules.damageFormula !== "subtractive" && rules.damageFormula !== "ratio")
    issues.push(issue("damageFormula", msg("Choose a damage formula.")));
  checkNumber(issues, "ratioK", rules.ratioK, L("K"), "positive");
  checkNumber(issues, "maxBattleTime", rules.maxBattleTime, L("Max battle time"), "positive");
  checkNumber(issues, "maxEvents", rules.maxEvents, L("Max events"), "positiveInteger");
  return issues;
}

function checkRange(issues: FieldIssue[], field: string, r: Range | null, label: Msg, unit: "rate" | "seconds"): void {
  if (!r) return;
  if (!isFiniteNumber(r.min) || !isFiniteNumber(r.max)) return void issues.push(issue(field, msg("{label} must be finite numbers.", { label })));
  if (r.min > r.max) issues.push(issue(field, msg("{label}: minimum is above maximum.", { label })));
  if (unit === "rate" && (r.min < 0 || r.max > 1)) issues.push(issue(field, msg("{label} must be between 0% and 100%.", { label })));
  if (unit === "seconds" && r.min < 0) issues.push(issue(field, msg("{label} cannot be negative.", { label })));
}

export function validateBalance(b: BalanceTargets): FieldIssue[] {
  const issues: FieldIssue[] = [];
  checkRange(issues, "winRate", b.winRate, L("Win-rate target"), "rate");
  if (b.maxDrawRate !== null && (!isFiniteNumber(b.maxDrawRate) || b.maxDrawRate < 0 || b.maxDrawRate > 1))
    issues.push(issue("maxDrawRate", msg("Max draw rate must be between 0% and 100%.")));
  checkRange(issues, "durationS", b.durationS, L("Duration target"), "seconds");
  b.matchups.forEach((m, i) => checkRange(issues, `matchups.${i}.winRate`, m.winRate, L("Matchup win-rate target"), "rate"));
  return issues;
}

export function validateItem(item: Item): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (item.name.trim() === "") issues.push(issue("name", msg("Name is required.")));
  checkNumber(issues, "cost", item.cost, L("Cost"), "nonNegative");
  for (const k of STAT_KEYS) checkNumber(issues, `mods.${k}`, item.mods[k], L("Modifier"), "any");
  return issues;
}

export function validateEncounter(e: Encounter, characterIds: ReadonlySet<Id>): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (e.name.trim() === "") issues.push(issue("name", msg("Name is required.")));
  if (!e.heroId) issues.push(issue("heroId", msg("Choose a hero.")));
  else if (!characterIds.has(e.heroId)) issues.push(issue("heroId", msg("The hero no longer exists.")));
  checkNumber(issues, "healBetweenWaves", e.healBetweenWaves, L("Heal between waves"), "probability");
  if (e.waves.length === 0) issues.push(issue("waves", msg("Add at least one wave.")));
  e.waves.forEach((w, i) => {
    if (w.enemyIds.length === 0) issues.push(issue(`waves.${i}.enemyIds`, msg("Wave {n} has no enemies.", { n: i + 1 })));
    checkNumber(issues, `waves.${i}.reward`, w.reward, msg("Wave {n} reward", { n: i + 1 }), "nonNegative");
  });
  return issues;
}

export function validateProject(project: Project): ProjectIssue[] {
  const skillIds = new Set(project.skills.map((s) => s.id));
  const out: ProjectIssue[] = [];
  for (const issue of validateRules(project.rules)) out.push({ ...issue, entity: "rules" });
  for (const issue of validateBalance(project.balance)) out.push({ ...issue, entity: "balance" });
  for (const s of project.skills)
    for (const issue of validateSkill(s))
      out.push({ ...issue, entity: "skill", entityId: s.id, entityName: s.name });
  for (const c of project.characters)
    for (const issue of validateCharacter(c, skillIds))
      out.push({ ...issue, entity: "character", entityId: c.id, entityName: c.name });
  for (const it of project.items) for (const issue of validateItem(it)) out.push({ ...issue, entity: "item", entityId: it.id, entityName: it.name });
  const charIds = new Set(project.characters.map((c) => c.id));
  for (const e of project.encounters)
    for (const issue of validateEncounter(e, charIds)) out.push({ ...issue, entity: "encounter", entityId: e.id, entityName: e.name });
  return out;
}

/** Convenience for inspector fields: issues keyed by field path, rendered in `lang`. */
export function issuesByField(issues: readonly FieldIssue[], lang: Lang = "en"): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const i of issues) (map[i.field] ??= []).push(format(i.msg, lang));
  return map;
}
