import type { CombatRules } from "@/domain/types";
import { simulateBattle } from "./battle";
import { deriveSeed } from "./prng";
import type { BattleResult, DrawReason, EngineCombatant } from "./types";

/**
 * Batch of 1v1 battles (A = team 0, B = team 1). Per-battle results are kept
 * compactly so Analytics can build distributions and replay any battle.
 */

export const BATTLE_COUNTS = [100, 1000, 10000] as const;
export type BattleCount = (typeof BATTLE_COUNTS)[number];

export interface DuelInputs {
  a: EngineCombatant;
  b: EngineCombatant;
  rules: CombatRules;
  skillsReadyAtStart: boolean;
}

/** outcome codes: 0 = A wins, 1 = B wins, 2 = draw */
export interface DuelBattles {
  outcome: number[];
  durationMs: number[];
  damageA: number[];
  damageB: number[];
  /** Draw reason per battle; "" for decisive battles. */
  drawReason: ("" | DrawReason)[];
}

export const emptyBattles = (): DuelBattles => ({ outcome: [], durationMs: [], damageA: [], damageB: [], drawReason: [] });

export function battleSeed(masterSeed: number, index: number): number {
  return deriveSeed(masterSeed, index);
}

export function runDuel(inputs: DuelInputs, masterSeed: number, index: number, log = false): BattleResult {
  return simulateBattle(
    { teams: [[inputs.a], [inputs.b]], rules: inputs.rules, skillsReadyAtStart: inputs.skillsReadyAtStart },
    battleSeed(masterSeed, index),
    { log },
  );
}

/** Runs battles [from, to) and appends them to `into`. Pure apart from mutating `into`. */
export function runDuelChunk(inputs: DuelInputs, masterSeed: number, from: number, to: number, into: DuelBattles): void {
  for (let i = from; i < to; i++) {
    const r = runDuel(inputs, masterSeed, i);
    into.outcome.push(r.winner === 0 ? 0 : r.winner === 1 ? 1 : 2);
    into.durationMs.push(r.durationMs);
    into.damageA.push(r.damageDealt[0][0]!);
    into.damageB.push(r.damageDealt[1][0]!);
    into.drawReason.push(r.winner === null ? (r.reason as DrawReason) : "");
  }
}

/** Synchronous convenience (tests, scripts). The UI runs chunks in a Worker. */
export function runDuelBatch(inputs: DuelInputs, masterSeed: number, battles: number): DuelBattles {
  const out = emptyBattles();
  runDuelChunk(inputs, masterSeed, 0, battles, out);
  return out;
}
