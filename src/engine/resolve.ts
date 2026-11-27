import { fail, ok, type Result } from "@/domain/result";
import type { Character, Id, Project, Skill } from "@/domain/types";
import { validateCharacter, validateRules, validateSkill } from "@/domain/validation";
import type { EngineCombatant, EngineSkill } from "./types";

/** Seconds → integer milliseconds. Interval is clamped to ≥ 1 ms. */
export const toMs = (seconds: number) => Math.round(seconds * 1000);

export function toEngineSkill(s: Skill): EngineSkill {
  return {
    id: s.id,
    name: s.name,
    cooldownMs: Math.max(0, toMs(s.cooldown)),
    canCrit: s.canCrit,
    damageMultipliers: s.effects.filter((e) => e.type === "damage").map((e) => e.multiplier),
  };
}

/**
 * Effective stats used by the engine. M4 adds equipment modifiers here; until
 * then effective = base.
 */
export function effectiveStats(c: Character, _project: Pick<Project, "skills">): Pick<Character, "hp" | "attack" | "defense" | "attackInterval" | "critChance" | "critMultiplier"> {
  return { hp: c.hp, attack: c.attack, defense: c.defense, attackInterval: c.attackInterval, critChance: c.critChance, critMultiplier: c.critMultiplier };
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
