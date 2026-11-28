import type { CombatRules, Id } from "@/domain/types";

/** Bump when battle rules change in a way that can change results. Stored with every run and snapshot. */
export const ENGINE_VERSION = "1.1.0";

export type EngineEffect =
  | { kind: "damage"; multiplier: number }
  | { kind: "trueDamage"; multiplier: number }
  | { kind: "armorBreak"; amount: number; durationMs: number };

/** A skill resolved for the engine: only what the simulation needs. */
export interface EngineSkill {
  id: Id;
  name: string;
  /** Milliseconds (integer). */
  cooldownMs: number;
  canCrit: boolean;
  /** In authoring order. */
  effects: EngineEffect[];
}

/** A combatant with final (effective) stats. Times in integer milliseconds. */
export interface EngineCombatant {
  id: Id;
  name: string;
  hp: number;
  attack: number;
  defense: number;
  attackIntervalMs: number;
  critChance: number;
  critMultiplier: number;
  /** Priority order: index 0 is tried first. */
  skills: EngineSkill[];
}

export interface BattleSetup {
  /** Team 0 and team 1. 1v1 = one combatant each. */
  teams: [EngineCombatant[], EngineCombatant[]];
  rules: CombatRules;
  /** true: all skills ready at t=0. false: each skill starts on its full cooldown. */
  skillsReadyAtStart: boolean;
  /** Optional starting HP per team member (e.g. a hero carrying damage between waves). */
  startHp?: [number[]?, number[]?];
}

export type EndReason = "teamDefeated" | "simultaneousDeath" | "maxBattleTime" | "maxEvents";

export interface BattleEvent {
  /** Milliseconds since battle start. */
  t: number;
  team: 0 | 1;
  actor: number;
  targetTeam: 0 | 1;
  target: number;
  /** "basic" or the skill ID. */
  action: string;
  actionName: string;
  damage: number;
  crit: boolean;
  /** Armor break applied by this action, if any (total amount, longest duration in ms). */
  armorBreak?: { amount: number; durationMs: number };
  /** Target HP after this tick's damage was applied (can be ≤ 0). */
  targetHpAfter: number;
}

export interface BattleResult {
  /** 0 or 1; null = draw. */
  winner: 0 | 1 | null;
  reason: EndReason;
  durationMs: number;
  events: number;
  /** Per team, per member: total damage dealt. */
  damageDealt: [number[], number[]];
  /** Per team, per member: HP at the end (≤ 0 = defeated). */
  hpLeft: [number[], number[]];
  crits: [number, number];
  skillCasts: [number, number];
  log?: BattleEvent[];
}

export type DrawReason = Exclude<EndReason, "teamDefeated">;
