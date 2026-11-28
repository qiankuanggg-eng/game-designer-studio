import type { Project } from "@/domain/types";
import { effectiveStats } from "./resolve";
import { ENGINE_VERSION } from "./types";

/**
 * Unity export (V3 preview). Produces JSON shaped for Unity's JsonUtility:
 * a top-level object (JsonUtility can't read a top-level array), only flat
 * serializable classes and arrays of them or of primitives, no unions, no
 * dictionaries, no nulls. The matching C# classes live in docs/unity/GdsData.cs.
 *
 * Times stay in seconds as in the editor. Effective stats (base + equipment)
 * are included so a game can use them directly; base stats are kept too.
 */

export const UNITY_SCHEMA = "gds-unity-1";

export interface UnityStats {
  hp: number;
  attack: number;
  defense: number;
  attackInterval: number;
  critChance: number;
  critMultiplier: number;
}

/** JsonUtility has no unions: one flat class, unused fields are 0. type: "damage" | "trueDamage" | "armorBreak". */
export interface UnityEffect {
  type: string;
  multiplier: number;
  amount: number;
  duration: number;
}

export interface UnityExport {
  schema: string;
  engineVersion: string;
  projectName: string;
  exportedAt: string;
  rules: { damageFormula: string; ratioK: number; maxBattleTime: number; maxEvents: number };
  characters: { id: string; name: string; characterClass: string; level: number; baseStats: UnityStats; effectiveStats: UnityStats; skillIds: string[]; equipmentIds: string[] }[];
  skills: { id: string; name: string; description: string; cooldown: number; canCrit: boolean; effects: UnityEffect[] }[];
  items: { id: string; name: string; slot: string; cost: number; mods: UnityStats }[];
  encounters: { id: string; name: string; heroId: string; healBetweenWaves: number; waves: { name: string; reward: number; enemyIds: string[] }[] }[];
}

const stats = (s: UnityStats): UnityStats => ({
  hp: s.hp,
  attack: s.attack,
  defense: s.defense,
  attackInterval: s.attackInterval,
  critChance: s.critChance,
  critMultiplier: s.critMultiplier,
});

export function toUnityExport(project: Project, exportedAt = new Date().toISOString()): UnityExport {
  return {
    schema: UNITY_SCHEMA,
    engineVersion: ENGINE_VERSION,
    projectName: project.name,
    exportedAt,
    rules: { ...project.rules },
    characters: project.characters.map((c) => ({
      id: c.id,
      name: c.name,
      // `class` is a reserved word in C#.
      characterClass: c.class,
      level: c.level,
      baseStats: stats(c),
      effectiveStats: stats(effectiveStats(c, project)),
      skillIds: [...c.skillIds],
      equipmentIds: [...c.equipmentIds],
    })),
    skills: project.skills.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      cooldown: s.cooldown,
      canCrit: s.canCrit,
      effects: s.effects.map((e) => ({
        type: e.type,
        multiplier: e.type === "armorBreak" ? 0 : e.multiplier,
        amount: e.type === "armorBreak" ? e.amount : 0,
        duration: e.type === "armorBreak" ? e.duration : 0,
      })),
    })),
    items: project.items.map((i) => ({ id: i.id, name: i.name, slot: i.slot, cost: i.cost, mods: stats(i.mods) })),
    encounters: project.encounters.map((e) => ({
      id: e.id,
      name: e.name,
      heroId: e.heroId,
      healBetweenWaves: e.healBetweenWaves,
      waves: e.waves.map((w) => ({ name: w.name, reward: w.reward, enemyIds: [...w.enemyIds] })),
    })),
  };
}

export function unityFileName(project: Project): string {
  return `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project"}.unity.json`;
}
