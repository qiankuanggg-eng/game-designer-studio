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
  message: string;
}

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
  label: string,
  rule: "positive" | "nonNegative" | "probability" | "atLeastOne" | "positiveInteger" | "any",
): void {
  if (!isFiniteNumber(value)) {
    issues.push({ field, message: `${label} must be a finite number.` });
    return;
  }
  switch (rule) {
    case "positive":
      if (value <= 0) issues.push({ field, message: `${label} must be greater than 0.` });
      break;
    case "nonNegative":
      if (value < 0) issues.push({ field, message: `${label} cannot be negative.` });
      break;
    case "probability":
      if (value < 0 || value > 1) issues.push({ field, message: `${label} must be between 0 and 1.` });
      break;
    case "atLeastOne":
      if (value < 1) issues.push({ field, message: `${label} must be at least 1.` });
      break;
    case "positiveInteger":
      if (!Number.isInteger(value) || value < 1)
        issues.push({ field, message: `${label} must be a whole number of at least 1.` });
      break;
    case "any":
      break;
  }
}

export function validateEffect(effect: Effect, prefix: string): FieldIssue[] {
  const issues: FieldIssue[] = [];
  switch (effect.type) {
    case "damage":
      checkNumber(issues, `${prefix}.multiplier`, effect.multiplier, "Damage multiplier", "nonNegative");
      break;
    case "trueDamage":
      checkNumber(issues, `${prefix}.multiplier`, effect.multiplier, "True damage multiplier", "nonNegative");
      break;
    case "armorBreak":
      checkNumber(issues, `${prefix}.amount`, effect.amount, "Armor break amount", "nonNegative");
      checkNumber(issues, `${prefix}.duration`, effect.duration, "Armor break duration", "positive");
      break;
    default: {
      // Exhaustiveness guard: adding a new Effect member forces a case here.
      const never: never = effect;
      issues.push({ field: prefix, message: `Unknown effect type "${String((never as { type?: unknown }).type)}".` });
    }
  }
  return issues;
}

export function validateSkill(skill: Skill): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (skill.name.trim() === "") issues.push({ field: "name", message: "Name is required." });
  checkNumber(issues, "cooldown", skill.cooldown, "Cooldown", "nonNegative");
  if (skill.effects.length === 0) issues.push({ field: "effects", message: "Add at least one effect." });
  skill.effects.forEach((e, i) => issues.push(...validateEffect(e, `effects.${i}`)));
  return issues;
}

/** `skillIds` are checked against the provided skill set when given. */
export function validateCharacter(character: Character, knownSkillIds?: ReadonlySet<Id>): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (character.name.trim() === "") issues.push({ field: "name", message: "Name is required." });
  checkNumber(issues, "level", character.level, "Level", "positiveInteger");
  checkNumber(issues, "hp", character.hp, "HP", "positive");
  checkNumber(issues, "attack", character.attack, "Attack", "nonNegative");
  checkNumber(issues, "defense", character.defense, "Defense", "nonNegative");
  checkNumber(issues, "attackInterval", character.attackInterval, "Attack interval", "positive");
  checkNumber(issues, "critChance", character.critChance, "Crit chance", "probability");
  checkNumber(issues, "critMultiplier", character.critMultiplier, "Crit multiplier", "atLeastOne");

  const seen = new Set<Id>();
  character.skillIds.forEach((sid, i) => {
    if (seen.has(sid)) issues.push({ field: `skillIds.${i}`, message: "Skill is assigned more than once." });
    seen.add(sid);
    if (knownSkillIds && !knownSkillIds.has(sid))
      issues.push({ field: `skillIds.${i}`, message: "References a skill that no longer exists." });
  });
  return issues;
}

export function validateRules(rules: CombatRules): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (rules.damageFormula !== "subtractive" && rules.damageFormula !== "ratio")
    issues.push({ field: "damageFormula", message: "Choose a damage formula." });
  checkNumber(issues, "ratioK", rules.ratioK, "K", "positive");
  checkNumber(issues, "maxBattleTime", rules.maxBattleTime, "Max battle time", "positive");
  checkNumber(issues, "maxEvents", rules.maxEvents, "Max events", "positiveInteger");
  return issues;
}

function checkRange(issues: FieldIssue[], field: string, r: Range | null, label: string, unit: "rate" | "seconds"): void {
  if (!r) return;
  if (!isFiniteNumber(r.min) || !isFiniteNumber(r.max)) return void issues.push({ field, message: `${label} must be finite numbers.` });
  if (r.min > r.max) issues.push({ field, message: `${label}: minimum is above maximum.` });
  if (unit === "rate" && (r.min < 0 || r.max > 1)) issues.push({ field, message: `${label} must be between 0% and 100%.` });
  if (unit === "seconds" && r.min < 0) issues.push({ field, message: `${label} cannot be negative.` });
}

export function validateBalance(b: BalanceTargets): FieldIssue[] {
  const issues: FieldIssue[] = [];
  checkRange(issues, "winRate", b.winRate, "Win-rate target", "rate");
  if (b.maxDrawRate !== null && (!isFiniteNumber(b.maxDrawRate) || b.maxDrawRate < 0 || b.maxDrawRate > 1))
    issues.push({ field: "maxDrawRate", message: "Max draw rate must be between 0% and 100%." });
  checkRange(issues, "durationS", b.durationS, "Duration target", "seconds");
  b.matchups.forEach((m, i) => checkRange(issues, `matchups.${i}.winRate`, m.winRate, "Matchup win-rate target", "rate"));
  return issues;
}

export function validateItem(item: Item): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (item.name.trim() === "") issues.push({ field: "name", message: "Name is required." });
  checkNumber(issues, "cost", item.cost, "Cost", "nonNegative");
  for (const k of STAT_KEYS) checkNumber(issues, `mods.${k}`, item.mods[k], "Modifier", "any");
  return issues;
}

export function validateEncounter(e: Encounter, characterIds: ReadonlySet<Id>): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (e.name.trim() === "") issues.push({ field: "name", message: "Name is required." });
  if (!e.heroId) issues.push({ field: "heroId", message: "Choose a hero." });
  else if (!characterIds.has(e.heroId)) issues.push({ field: "heroId", message: "The hero no longer exists." });
  checkNumber(issues, "healBetweenWaves", e.healBetweenWaves, "Heal between waves", "probability");
  if (e.waves.length === 0) issues.push({ field: "waves", message: "Add at least one wave." });
  e.waves.forEach((w, i) => {
    if (w.enemyIds.length === 0) issues.push({ field: `waves.${i}.enemyIds`, message: `Wave ${i + 1} has no enemies.` });
    checkNumber(issues, `waves.${i}.reward`, w.reward, `Wave ${i + 1} reward`, "nonNegative");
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

/** Convenience for inspector fields: issues keyed by field path. */
export function issuesByField(issues: readonly FieldIssue[]): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const { field, message } of issues) (map[field] ??= []).push(message);
  return map;
}
