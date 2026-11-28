/**
 * Domain model for Game Designer Studio — schema v1.
 *
 * Pure types only: no React, no storage. Every persisted entity has a stable
 * string ID. `Effect` is a discriminated union on `type`; new effect kinds are
 * added as new union members, so existing v1 data never needs migrating just
 * because a new kind exists.
 */

export type Id = string;

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

/** M1: the only implemented effect. Damage = attacker.attack × multiplier, then rules formula. */
export interface DamageEffect {
  type: "damage";
  multiplier: number;
}

/** Engine 1.1: attack × multiplier, ignoring defense (floor 1). Crits apply. */
export interface TrueDamageEffect {
  type: "trueDamage";
  multiplier: number;
}

/**
 * Engine 1.1: lowers the target's defense by `amount` for `duration` seconds.
 * Re-applying the same skill refreshes the duration (no stacking); breaks from
 * different skills add up. Defense never goes below 0.
 */
export interface ArmorBreakEffect {
  type: "armorBreak";
  amount: number;
  duration: number;
}

/**
 * Union of all effect kinds. Adding a member needs a case in validateEffect,
 * parseEffect, the engine (resolve + battle) and the Skill inspector — the
 * `never` guards point at each one. Still planned:
 *   dot, buff/debuff, dodge, resourceCost (neili).
 */
export type Effect = DamageEffect | TrueDamageEffect | ArmorBreakEffect;
export type EffectType = Effect["type"];
export const EFFECT_TYPES: readonly EffectType[] = ["damage", "trueDamage", "armorBreak"] as const;

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export interface Skill {
  id: Id;
  name: string;
  description: string;
  /** Seconds, >= 0. */
  cooldown: number;
  canCrit: boolean;
  effects: Effect[];
}

export interface Character {
  id: Id;
  name: string;
  class: string;
  level: number;
  hp: number;
  attack: number;
  defense: number;
  /** Seconds between basic attacks, > 0. */
  attackInterval: number;
  /** Probability in [0, 1]. */
  critChance: number;
  critMultiplier: number;
  /** Ordered; index 0 = highest cast priority. Each ID must reference a Skill in the same project. */
  skillIds: Id[];
  /** Equipped items (schema v3). Their modifiers stack additively on the base stats. */
  equipmentIds: Id[];
  notes: string;
}

/** Flat additive stat modifiers (0 = no change). attackInterval in seconds; critChance in probability points. */
export interface StatMods {
  hp: number;
  attack: number;
  defense: number;
  attackInterval: number;
  critChance: number;
  critMultiplier: number;
}

export const STAT_KEYS = ["hp", "attack", "defense", "attackInterval", "critChance", "critMultiplier"] as const satisfies readonly (keyof StatMods)[];

export interface Item {
  id: Id;
  name: string;
  description: string;
  slot: string;
  mods: StatMods;
  /** Price in gold (economy sink), >= 0. */
  cost: number;
}

export interface Wave {
  id: Id;
  name: string;
  /** Character IDs; the same character may appear several times (several instances). */
  enemyIds: Id[];
  /** Gold awarded for clearing the wave (economy source), >= 0. */
  reward: number;
}

/** A hero fights waves in order; HP carries over between waves. */
export interface Encounter {
  id: Id;
  name: string;
  description: string;
  heroId: Id;
  waves: Wave[];
  /** Fraction of max HP restored after each cleared wave, 0–1. */
  healBetweenWaves: number;
}

export type DamageFormula = "subtractive" | "ratio";

/** Project-level combat rules. M1 stores/edits them; the M2 engine consumes them. */
export interface CombatRules {
  /**
   * subtractive: max(1, attack × multiplier − defense)
   * ratio:       max(1, attack × multiplier × K / (K + defense))
   */
  damageFormula: DamageFormula;
  /** K for the ratio formula, > 0. Default 100. */
  ratioK: number;
  /** Seconds of simulated time before a battle is declared a draw (timeout). */
  maxBattleTime: number;
  /** Max processed events before a battle is declared a draw (safety cap). */
  maxEvents: number;
}

export interface Range {
  min: number;
  max: number;
}

/**
 * Balance targets (schema v2). Nothing is assumed: every target is optional and
 * starts unset — 50% is NOT treated as optimal by default. Matchup targets
 * override the project default for a specific A-vs-B pairing (order matters).
 */
export interface BalanceTargets {
  /** Default acceptable win-rate range for side A, 0–1. */
  winRate: Range | null;
  /** Maximum acceptable draw rate, 0–1. */
  maxDrawRate: number | null;
  /** Acceptable mean battle duration, seconds. */
  durationS: Range | null;
  matchups: MatchupTarget[];
}

export interface MatchupTarget {
  aId: Id;
  bId: Id;
  winRate: Range;
  note: string;
}

export interface Project {
  id: Id;
  name: string;
  description: string;
  /** ISO 8601 timestamps. */
  createdAt: string;
  updatedAt: string;
  /** True for the built-in demo project (editable demo data). */
  isSample: boolean;
  rules: CombatRules;
  balance: BalanceTargets;
  characters: Character[];
  skills: Skill[];
  /** Schema v3. */
  items: Item[];
  /** Schema v3. */
  encounters: Encounter[];
}

/** On-disk / export envelope. `schemaVersion` drives migrations. */
export interface ProjectDocument {
  schemaVersion: number;
  app: "game-designer-studio";
  exportedAt?: string;
  project: Project;
}

// ---------------------------------------------------------------------------
// Reserved for M2/M3 — types only, no UI or persistence in M1.
// ---------------------------------------------------------------------------

export interface SimulationConfig {
  projectId: Id;
  attackerId: Id;
  defenderId: Id;
  battles: 100 | 1000 | 10000;
  masterSeed: number;
  /** Whether skills start ready at t=0 (default true) or start on cooldown. */
  skillsReadyAtStart: boolean;
}

export type BattleOutcome = "attackerWin" | "defenderWin" | "draw";
export type DrawReason = "simultaneousDeath" | "maxBattleTime" | "maxEvents";

export interface SimulationResult {
  config: SimulationConfig;
  engineVersion: string;
  requested: number;
  completed: number;
  /** False if cancelled; partial results must be labelled as incomplete. */
  isComplete: boolean;
  attackerWins: number;
  defenderWins: number;
  draws: number;
  drawReasons: Record<DrawReason, number>;
}

export interface VersionSnapshot {
  id: Id;
  projectId: Id;
  label: string;
  note?: string;
  createdAt: string;
  engineVersion: string;
  /** Deep-frozen copies at snapshot time. */
  rules: Readonly<CombatRules>;
  characters: readonly Readonly<Character>[];
  skills: readonly Readonly<Skill>[];
}
