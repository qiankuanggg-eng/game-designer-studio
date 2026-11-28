import { fail, ok, type Result } from "@/domain/result";
import { STAT_KEYS, type Character, type Id, type Project, type Skill } from "@/domain/types";
import { validateCharacter, validateEncounter, validateRules, validateSkill } from "@/domain/validation";
import type { EncounterInputs } from "./encounter";
import type { EngineCombatant, EngineSkill } from "./types";

/** Seconds → integer milliseconds. Interval is clamped to ≥ 1 ms. */
export const toMs = (seconds: number) => Math.round(seconds * 1000);

export function toEngineSkill(s: Skill): EngineSkill {
  return {
    id: s.id,
    name: s.name,
    cooldownMs: Math.max(0, toMs(s.cooldown)),
    canCrit: s.canCrit,
    effects: s.effects.map((e) => {
      switch (e.type) {
        case "damage":
          return { kind: "damage" as const, multiplier: e.multiplier };
        case "trueDamage":
          return { kind: "trueDamage" as const, multiplier: e.multiplier };
        case "armorBreak":
          return { kind: "armorBreak" as const, amount: e.amount, durationMs: Math.max(1, toMs(e.duration)) };
      }
    }),
  };
}

export type CombatStats = Pick<Character, "hp" | "attack" | "defense" | "attackInterval" | "critChance" | "critMultiplier">;

/**
 * Effective stats = base stats + the sum of every equipped item's modifiers
 * (flat, additive, order-independent). Results are validated like base stats,
 * so gear that pushes crit chance above 1 or attack interval to 0 is refused
 * with an explanation rather than silently clamped.
 */
export function effectiveStats(c: Character, project: Pick<Project, "items">): CombatStats {
  const out: CombatStats = { hp: c.hp, attack: c.attack, defense: c.defense, attackInterval: c.attackInterval, critChance: c.critChance, critMultiplier: c.critMultiplier };
  for (const iid of c.equipmentIds) {
    const item = project.items.find((i) => i.id === iid);
    if (item) for (const k of STAT_KEYS) out[k] += item.mods[k];
  }
  return out;
}

/**
 * Resolves a character for simulation. Refuses invalid input with readable
 * errors rather than simulating nonsense (e.g. HP ≤ 0, crit chance 1.5).
 */
export function resolveCombatant(project: Project, characterId: Id): Result<EngineCombatant> {
  const c = project.characters.find((x) => x.id === characterId);
  if (!c) return fail("Character not found.");
  const skillsById = new Map(project.skills.map((s) => [s.id, s]));
  const errors = validateCharacter(c, new Set(skillsById.keys())).map((i) => `${c.name || "Unnamed"}: ${i.field} — ${i.message}`);
  for (const sid of c.skillIds) {
    const s = skillsById.get(sid);
    if (s) for (const i of validateSkill(s)) errors.push(`Skill "${s.name || "Unnamed"}": ${i.field} — ${i.message}`);
  }
  if (errors.length) return fail(...errors);
  const st = effectiveStats(c, project);
  if (c.equipmentIds.length) {
    const eff = validateCharacter({ ...c, ...st }).filter((i) => i.field in st);
    if (eff.length) return fail(...eff.map((i) => `${c.name || "Unnamed"} with equipment: ${i.field} — ${i.message}`));
  }
  return ok({
    id: c.id,
    name: c.name,
    hp: st.hp,
    attack: st.attack,
    defense: st.defense,
    attackIntervalMs: Math.max(1, toMs(st.attackInterval)),
    critChance: st.critChance,
    critMultiplier: st.critMultiplier,
    skills: c.skillIds.map((sid) => toEngineSkill(skillsById.get(sid)!)),
  });
}

export function checkRules(project: Project): Result<void> {
  const issues = validateRules(project.rules);
  return issues.length ? fail(...issues.map((i) => `Rules: ${i.field} — ${i.message}`)) : ok(undefined);
}

/** Resolves an encounter (hero + every wave's enemies) for simulation, validating everything first. */
export function resolveEncounter(project: Project, encounterId: Id, skillsReadyAtStart = true): Result<EncounterInputs> {
  const e = project.encounters.find((x) => x.id === encounterId);
  if (!e) return fail("Encounter not found.");
  const issues = validateEncounter(e, new Set(project.characters.map((c) => c.id)));
  const rules = checkRules(project);
  const errors = [...issues.map((i) => `${e.name}: ${i.message}`), ...(rules.ok ? [] : rules.errors)];
  if (errors.length) return fail(...errors);
  const cache = new Map<Id, Result<EngineCombatant>>();
  const get = (id: Id) => {
    if (!cache.has(id)) cache.set(id, resolveCombatant(project, id));
    return cache.get(id)!;
  };
  const hero = get(e.heroId);
  if (!hero.ok) return hero;
  const waves: EncounterInputs["waves"] = [];
  for (const [i, w] of e.waves.entries()) {
    const enemies: EngineCombatant[] = [];
    for (const id of w.enemyIds) {
      const r = get(id);
      if (!r.ok) return fail(...r.errors.map((m) => `Wave ${i + 1}: ${m}`));
      enemies.push(r.value);
    }
    waves.push({ name: w.name || `Wave ${i + 1}`, reward: w.reward, enemies });
  }
  return ok({ hero: hero.value, waves, healBetweenWaves: e.healBetweenWaves, rules: { ...project.rules }, skillsReadyAtStart });
}
