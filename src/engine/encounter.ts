import type { CombatRules } from "@/domain/types";
import { wilson, type Rate } from "./analysis";
import { simulateBattle } from "./battle";
import { deriveSeed } from "./prng";
import type { BattleResult, EngineCombatant } from "./types";

/**
 * Encounter = one hero vs consecutive waves (roguelite-style).
 *  - Each wave is a separate battle (team engine): hero vs all wave enemies.
 *  - The hero's HP carries over; after each cleared wave they heal
 *    healBetweenWaves × max HP (capped at max). Cooldowns reset each wave.
 *  - A loss or a draw (timeout / event cap / mutual kill) ends the run at that wave.
 *  - Clearing a wave earns its gold reward.
 *  - Run i uses seed deriveSeed(master, i); wave w of that run uses deriveSeed(runSeed, w),
 *    so any run — and any wave in it — can be replayed alone.
 */

export interface EncounterInputs {
  hero: EngineCombatant;
  waves: { name: string; reward: number; enemies: EngineCombatant[] }[];
  healBetweenWaves: number;
  rules: CombatRules;
  skillsReadyAtStart: boolean;
}

export type EncounterEnd = "cleared" | "defeated" | "simultaneousDeath" | "maxBattleTime" | "maxEvents";

export interface EncounterRunResult {
  wavesCleared: number;
  end: EncounterEnd;
  gold: number;
  durationMs: number;
  /** Hero HP right after each cleared wave (before healing). */
  hpAfterWave: number[];
  battles?: BattleResult[];
}

export function runEncounterOnce(inputs: EncounterInputs, masterSeed: number, runIndex: number, log = false): EncounterRunResult {
  const runSeed = deriveSeed(masterSeed, runIndex);
  const maxHp = inputs.hero.hp;
  let hp = maxHp;
  let gold = 0;
  let durationMs = 0;
  const hpAfterWave: number[] = [];
  const battles: BattleResult[] = [];
  for (let w = 0; w < inputs.waves.length; w++) {
    const wave = inputs.waves[w]!;
    const r = simulateBattle(
      { teams: [[inputs.hero], wave.enemies], rules: inputs.rules, skillsReadyAtStart: inputs.skillsReadyAtStart, startHp: [[hp]] },
      deriveSeed(runSeed, w),
      { log },
    );
    if (log) battles.push(r);
    durationMs += r.durationMs;
    if (r.winner !== 0) {
      const end: EncounterEnd = r.winner === 1 ? "defeated" : (r.reason as EncounterEnd);
      return { wavesCleared: w, end, gold, durationMs, hpAfterWave, ...(log ? { battles } : {}) };
    }
    hp = r.hpLeft[0][0]!;
    hpAfterWave.push(hp);
    gold += wave.reward;
    hp = Math.min(maxHp, hp + inputs.healBetweenWaves * maxHp);
  }
  return { wavesCleared: inputs.waves.length, end: "cleared", gold, durationMs, hpAfterWave, ...(log ? { battles } : {}) };
}

export interface EncounterBatch {
  wavesCleared: number[];
  gold: number[];
  durationMs: number[];
  end: EncounterEnd[];
  /** Per wave: sum of hero HP after clearing it (divide by cleared count for the mean). */
  hpAfterSum: number[];
}

export const emptyEncounterBatch = (waves: number): EncounterBatch => ({ wavesCleared: [], gold: [], durationMs: [], end: [], hpAfterSum: Array(waves).fill(0) });

export function runEncounterChunk(inputs: EncounterInputs, masterSeed: number, from: number, to: number, into: EncounterBatch): void {
  for (let i = from; i < to; i++) {
    const r = runEncounterOnce(inputs, masterSeed, i);
    into.wavesCleared.push(r.wavesCleared);
    into.gold.push(r.gold);
    into.durationMs.push(r.durationMs);
    into.end.push(r.end);
    r.hpAfterWave.forEach((h, w) => (into.hpAfterSum[w] = (into.hpAfterSum[w] ?? 0) + h));
  }
}

export interface WaveStat {
  name: string;
  reward: number;
  /** Runs that started this wave. */
  reached: number;
  /** Runs that cleared it. */
  cleared: number;
  /** P(clear | reached) — how hard this wave is on its own, given the HP heroes arrive with. */
  clearGivenReached: Rate;
  /** P(cleared this wave and every wave before it) over all runs — the survival curve. */
  survival: Rate;
  meanHpAfter: number | null;
}

export interface EncounterSummary {
  n: number;
  waves: WaveStat[];
  fullClear: Rate;
  meanGold: number;
  medianGold: number;
  meanWavesCleared: number;
  meanDurationS: number;
  ends: Record<EncounterEnd, number>;
}

const rate = (k: number, n: number): Rate => ({ k, n, p: n ? k / n : 0, ci: wilson(k, n) });

export function summarizeEncounter(b: EncounterBatch, waves: { name: string; reward: number }[]): EncounterSummary {
  const n = b.wavesCleared.length;
  const ends: Record<EncounterEnd, number> = { cleared: 0, defeated: 0, simultaneousDeath: 0, maxBattleTime: 0, maxEvents: 0 };
  for (const e of b.end) ends[e]++;
  const stats = waves.map((w, i) => {
    const reached = b.wavesCleared.filter((c) => c >= i).length;
    const cleared = b.wavesCleared.filter((c) => c >= i + 1).length;
    return {
      name: w.name,
      reward: w.reward,
      reached,
      cleared,
      clearGivenReached: rate(cleared, reached),
      survival: rate(cleared, n),
      meanHpAfter: cleared ? b.hpAfterSum[i]! / cleared : null,
    };
  });
  const sortedGold = [...b.gold].sort((x, y) => x - y);
  return {
    n,
    waves: stats,
    fullClear: rate(ends.cleared, n),
    meanGold: n ? b.gold.reduce((s, g) => s + g, 0) / n : 0,
    medianGold: n ? sortedGold[Math.floor((n - 1) / 2)]! : 0,
    meanWavesCleared: n ? b.wavesCleared.reduce((s, x) => s + x, 0) / n : 0,
    meanDurationS: n ? b.durationMs.reduce((s, x) => s + x, 0) / n / 1000 : 0,
    ends,
  };
}

/**
 * Economy: how many runs until the hero can afford an item, from the gold-per-run
 * distribution of an encounter batch. Expected runs = cost / mean gold per run
 * (∞ if no gold is ever earned). Also reports the share of single runs that alone earn enough.
 */
export function affordability(gold: readonly number[], cost: number): { expectedRuns: number; pSingleRun: Rate; meanGold: number } {
  const n = gold.length;
  const meanGold = n ? gold.reduce((s, g) => s + g, 0) / n : 0;
  const enough = gold.filter((g) => g >= cost).length;
  return { expectedRuns: cost <= 0 ? 0 : meanGold > 0 ? cost / meanGold : Infinity, pSingleRun: rate(enough, n), meanGold };
}
