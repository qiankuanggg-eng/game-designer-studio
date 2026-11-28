import { emptyBalanceTargets, nowIso } from "./defaults";
import type { Character, Encounter, Item, Project, Skill } from "./types";

/**
 * Built-in original "Dark Wuxia" demo project — editable demo data.
 *
 * IDs are fixed so "Reset sample project" replaces the same project instead of
 * creating duplicates. Design intent (see docs/ROADMAP.md → Sample design):
 * under the `subtractive` formula the roster forms a counter cycle
 *   Bandit → Guardian → Assassin → Bandit, with Swordsman as the generalist.
 * Switching to `ratio` removes flat-defense effects and the matchups become
 * close to a transitive power order — a deliberate demo of why the rules
 * toggle matters. Numbers were tuned with a back-of-envelope expected-DPS
 * estimate, NOT a simulation; M2 will verify with the real engine.
 */

export const SAMPLE_PROJECT_ID = "sample-dark-wuxia";

const skills: Skill[] = [
  {
    id: "sample-skill-flowing-cut",
    name: "Flowing River Cut",
    description: "A clean, reliable follow-through strike.",
    cooldown: 4,
    canCrit: true,
    effects: [{ type: "damage", multiplier: 1.8 }],
  },
  {
    id: "sample-skill-reckless-cleave",
    name: "Reckless Cleave",
    description: "A wild overhead chop that ignores footing — big, slow, hard to block.",
    cooldown: 5,
    canCrit: true,
    effects: [{ type: "damage", multiplier: 2.8 }],
  },
  {
    id: "sample-skill-shadow-needle",
    name: "Shadow Needle",
    description: "A flick of poisoned needles. Fast but light — armor shrugs it off.",
    cooldown: 3,
    canCrit: true,
    effects: [{ type: "damage", multiplier: 1.4 }],
  },
  {
    id: "sample-skill-back-alley-needle",
    name: "Back-Alley Needle",
    description: "The Hired Knife's cheap copy of the Shadow Needle. Kept as its own skill so tuning the Assassin never changes encounter difficulty.",
    cooldown: 3,
    canCrit: true,
    effects: [{ type: "damage", multiplier: 1.4 }],
  },
  {
    id: "sample-skill-heartpiercer",
    name: "Heartpiercer",
    description: "A single lunge at a vital point.",
    cooldown: 10,
    canCrit: true,
    effects: [{ type: "damage", multiplier: 3.0 }],
  },
  {
    id: "sample-skill-iron-mountain",
    name: "Iron Mountain Strike",
    description: "A shoulder charge backed by the full weight of the body. Cannot crit.",
    cooldown: 8,
    canCrit: false,
    effects: [{ type: "damage", multiplier: 2.4 }],
  },
];

const characters: Character[] = [
  {
    id: "sample-char-swordsman",
    name: "Swordsman",
    class: "Swordsman",
    level: 10,
    hp: 1050,
    attack: 66,
    defense: 35,
    attackInterval: 1.0,
    critChance: 0.1,
    critMultiplier: 1.6,
    skillIds: ["sample-skill-flowing-cut"],
    equipmentIds: [],
    notes: "Generalist. No hard counters either way; the baseline to compare others against.",
  },
  {
    id: "sample-char-bandit",
    name: "Bandit",
    class: "Brawler",
    level: 10,
    hp: 820,
    attack: 100,
    defense: 10,
    attackInterval: 1.3,
    critChance: 0.05,
    critMultiplier: 1.5,
    skillIds: ["sample-skill-reckless-cleave"],
    equipmentIds: [],
    notes: "High attack, almost no defense. Heavy hits punch through armor (beats Guardian) but crumbles to rapid crits (loses to Assassin).",
  },
  {
    id: "sample-char-assassin",
    name: "Assassin",
    class: "Assassin",
    level: 10,
    hp: 800,
    attack: 54,
    defense: 20,
    attackInterval: 0.6,
    critChance: 0.35,
    critMultiplier: 2.0,
    skillIds: ["sample-skill-heartpiercer", "sample-skill-shadow-needle"],
    equipmentIds: [],
    notes: "Many light, crit-heavy hits. Shreds low-defense targets (beats Bandit); flat defense blunts every hit (loses to Guardian).",
  },
  {
    id: "sample-char-guardian",
    name: "Guardian",
    class: "Guardian",
    level: 10,
    hp: 1300,
    attack: 46,
    defense: 70,
    attackInterval: 1.5,
    critChance: 0.05,
    critMultiplier: 1.5,
    skillIds: ["sample-skill-iron-mountain"],
    equipmentIds: [],
    notes: "Huge HP and defense, slow. Walls off light attackers (beats Assassin); vulnerable to big single hits (loses to Bandit).",
  },
  {
    id: "sample-char-thug",
    name: "Mountain Thug",
    class: "Enemy",
    level: 6,
    hp: 260,
    attack: 82,
    defense: 5,
    attackInterval: 1.4,
    critChance: 0.05,
    critMultiplier: 1.5,
    skillIds: [],
    equipmentIds: [],
    notes: "Encounter enemy. Slow, fragile filler that chips away at the hero's HP.",
  },
  {
    id: "sample-char-hired-knife",
    name: "Hired Knife",
    class: "Enemy",
    level: 8,
    hp: 380,
    attack: 84,
    defense: 10,
    attackInterval: 0.8,
    critChance: 0.3,
    critMultiplier: 1.8,
    skillIds: ["sample-skill-back-alley-needle"],
    equipmentIds: [],
    notes: "Encounter enemy. A cheaper assassin: fast crits, low HP.",
  },
  {
    id: "sample-char-bodyguard",
    name: "Warlord's Bodyguard",
    class: "Enemy",
    level: 12,
    hp: 880,
    attack: 86,
    defense: 40,
    attackInterval: 1.6,
    critChance: 0.05,
    critMultiplier: 1.5,
    skillIds: ["sample-skill-iron-mountain"],
    equipmentIds: [],
    notes: "Encounter boss. Heavy armour: low-attack heroes barely scratch it.",
  },
];

const items: Item[] = [
  {
    id: "sample-item-iron-vambraces",
    name: "Iron Vambraces",
    description: "Forged bracers that turn aside glancing cuts.",
    slot: "Arms",
    mods: { hp: 0, attack: 0, defense: 15, attackInterval: 0, critChance: 0, critMultiplier: 0 },
    cost: 120,
  },
  {
    id: "sample-item-tempered-blade",
    name: "Tempered Blade",
    description: "A sharper edge, re-forged in a mountain smithy.",
    slot: "Weapon",
    mods: { hp: 0, attack: 10, defense: 0, attackInterval: 0, critChance: 0.05, critMultiplier: 0 },
    cost: 200,
  },
  {
    id: "sample-item-ginseng-root",
    name: "Thousand-Year Ginseng",
    description: "A rare root said to thicken the blood.",
    slot: "Consumable",
    mods: { hp: 250, attack: 0, defense: 0, attackInterval: 0, critChance: 0, critMultiplier: 0 },
    cost: 300,
  },
];

const encounters: Encounter[] = [
  {
    id: "sample-encounter-mountain-road",
    name: "Ambush on the Mountain Road",
    description: "A lone swordsman walks the pass at dusk. Bandits first, then their hired blade, then the warlord's bodyguard.",
    heroId: "sample-char-swordsman",
    healBetweenWaves: 0.3,
    waves: [
      { id: "sample-wave-1", name: "Lookout", enemyIds: ["sample-char-thug"], reward: 10 },
      { id: "sample-wave-2", name: "Thug Pair", enemyIds: ["sample-char-thug", "sample-char-thug"], reward: 20 },
      { id: "sample-wave-3", name: "Hired Knife", enemyIds: ["sample-char-hired-knife"], reward: 30 },
      { id: "sample-wave-4", name: "Knife and Thug", enemyIds: ["sample-char-hired-knife", "sample-char-thug"], reward: 45 },
      { id: "sample-wave-5", name: "The Bodyguard", enemyIds: ["sample-char-bodyguard"], reward: 90 },
    ],
  },
];

export function createSampleProject(): Project {
  const ts = nowIso();
  return {
    id: SAMPLE_PROJECT_ID,
    name: "Dark Wuxia (Sample)",
    description:
      "Editable demo data. Four original archetypes tuned so that, under the subtractive formula, each has a counter. Reset any time from the Workspace.",
    createdAt: ts,
    updatedAt: ts,
    isSample: true,
    rules: { damageFormula: "subtractive", ratioK: 100, maxBattleTime: 300, maxEvents: 10_000 },
    balance: emptyBalanceTargets(),
    skills: skills.map((s) => ({ ...s, effects: s.effects.map((e) => ({ ...e })) })),
    characters: characters.map((c) => ({ ...c, skillIds: [...c.skillIds], equipmentIds: [...c.equipmentIds] })),
    items: items.map((i) => ({ ...i, mods: { ...i.mods } })),
    encounters: encounters.map((e) => ({ ...e, waves: e.waves.map((w) => ({ ...w, enemyIds: [...w.enemyIds] })) })),
  };
}
