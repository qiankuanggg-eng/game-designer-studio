import { createId } from "./ids";
import type { BalanceTargets, Character, CombatRules, Encounter, Item, Project, Skill, StatMods, Wave } from "./types";

export const DEFAULT_RULES: Readonly<CombatRules> = Object.freeze({
  damageFormula: "ratio",
  ratioK: 100,
  maxBattleTime: 300,
  maxEvents: 10_000,
});

export const emptyBalanceTargets = (): BalanceTargets => ({ winRate: null, maxDrawRate: null, durationS: null, matchups: [] });

export function nowIso(): string {
  return new Date().toISOString();
}

export function createProject(input: { name: string; description?: string }): Project {
  const ts = nowIso();
  return {
    id: createId(),
    name: input.name.trim() || "Untitled Project",
    description: input.description ?? "",
    createdAt: ts,
    updatedAt: ts,
    isSample: false,
    rules: { ...DEFAULT_RULES },
    balance: emptyBalanceTargets(),
    characters: [],
    skills: [],
    items: [],
    encounters: [],
  };
}

export const zeroMods = (): StatMods => ({ hp: 0, attack: 0, defense: 0, attackInterval: 0, critChance: 0, critMultiplier: 0 });

export function createItem(overrides: Partial<Omit<Item, "id">> = {}): Item {
  return { id: createId(), name: "New Item", description: "", slot: "", mods: zeroMods(), cost: 100, ...overrides };
}

export function createWave(overrides: Partial<Omit<Wave, "id">> = {}): Wave {
  return { id: createId(), name: "Wave", enemyIds: [], reward: 10, ...overrides };
}

export function createEncounter(overrides: Partial<Omit<Encounter, "id">> = {}): Encounter {
  return { id: createId(), name: "New Encounter", description: "", heroId: "", waves: [], healBetweenWaves: 0.25, ...overrides };
}

export function createCharacter(overrides: Partial<Omit<Character, "id">> = {}): Character {
  return {
    id: createId(),
    name: "New Character",
    class: "",
    level: 1,
    hp: 1000,
    attack: 50,
    defense: 20,
    attackInterval: 1,
    critChance: 0.1,
    critMultiplier: 1.5,
    skillIds: [],
    equipmentIds: [],
    notes: "",
    ...overrides,
  };
}

export function createSkill(overrides: Partial<Omit<Skill, "id">> = {}): Skill {
  return {
    id: createId(),
    name: "New Skill",
    description: "",
    cooldown: 5,
    canCrit: true,
    effects: [{ type: "damage", multiplier: 1.5 }],
    ...overrides,
  };
}
