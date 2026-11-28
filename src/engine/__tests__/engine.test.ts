import { describe, expect, it } from "vitest";
import { createCharacter, createProject, createSkill, DEFAULT_RULES } from "@/domain/defaults";
import { createSampleProject } from "@/domain/sample";
import type { CombatRules } from "@/domain/types";
import { simulateBattle } from "../battle";
import { effectDamage } from "../damage";
import { runDuel, runDuelBatch } from "../duel";
import { deriveSeed, mulberry32 } from "../prng";
import { resolveCombatant } from "../resolve";
import type { BattleSetup, EngineCombatant, EngineSkill } from "../types";

const SUB: CombatRules = { ...DEFAULT_RULES, damageFormula: "subtractive" };
const RATIO: CombatRules = { ...DEFAULT_RULES, damageFormula: "ratio", ratioK: 100 };

function fighter(over: Partial<EngineCombatant> = {}): EngineCombatant {
  return { id: over.name ?? "f", name: "F", hp: 100, attack: 10, defense: 0, attackIntervalMs: 1000, critChance: 0, critMultiplier: 2, skills: [], ...over };
}
const skill = (over: Partial<EngineSkill> = {}): EngineSkill => ({ id: "s", name: "S", cooldownMs: 3000, canCrit: true, effects: [{ kind: "damage", multiplier: 2 }], ...over });
const duel = (a: EngineCombatant, b: EngineCombatant, rules = SUB, extra: Partial<BattleSetup> = {}): BattleSetup => ({ teams: [[a], [b]], rules, skillsReadyAtStart: true, ...extra });

describe("damage formulas", () => {
  it("subtractive: attack × multiplier − defense, floored at 1", () => {
    expect(effectDamage(SUB, 50, 2, 30)).toBe(70);
    expect(effectDamage(SUB, 10, 1, 500)).toBe(1);
  });
  it("ratio: attack × multiplier × K/(K+defense), floored at 1", () => {
    expect(effectDamage(RATIO, 100, 1, 100)).toBe(50);
    expect(effectDamage(RATIO, 100, 1.5, 0)).toBe(150);
    expect(effectDamage({ ...RATIO, ratioK: 50 }, 100, 1, 50)).toBe(50);
    expect(effectDamage(RATIO, 1, 0.001, 1e9)).toBe(1);
  });
  it("damage floor applies per effect (multiplier 0 still deals 1)", () => {
    expect(effectDamage(SUB, 100, 0, 0)).toBe(1);
  });
});

describe("timing, skills and crits", () => {
  it("first action at t = interval; basic attacks every interval", () => {
    const r = simulateBattle(duel(fighter({ attack: 10 }), fighter({ hp: 30, attack: 0 })), 1, { log: true });
    expect(r.log!.filter((e) => e.team === 0).map((e) => e.t)).toEqual([1000, 2000, 3000]);
    expect(r.winner).toBe(0);
    expect(r.durationMs).toBe(3000);
  });

  it("a ready skill replaces the basic attack and respects its cooldown", () => {
    const a = fighter({ attack: 10, skills: [skill({ cooldownMs: 2500, effects: [{ kind: "damage", multiplier: 3 }] })] });
    const r = simulateBattle(duel(a, fighter({ hp: 1000, attack: 0 }), SUB, { rules: { ...SUB, maxBattleTime: 6 } }), 1, { log: true });
    const mine = r.log!.filter((e) => e.team === 0).map((e) => `${e.t}:${e.action}`);
    // t=1000 skill (ready at 0) → ready again at 3500; t=2000,3000 basic; t=4000 skill → 6500; 5000, 6000 basic.
    expect(mine).toEqual(["1000:s", "2000:basic", "3000:basic", "4000:s", "5000:basic", "6000:basic"]);
    expect(r.reason).toBe("maxBattleTime");
  });

  it("priority order: the first ready skill wins", () => {
    const a = fighter({ skills: [skill({ id: "big", cooldownMs: 10_000 }), skill({ id: "small", cooldownMs: 0 })] });
    const r = simulateBattle(duel(a, fighter({ hp: 1000, attack: 0 }), SUB, { rules: { ...SUB, maxBattleTime: 3 } }), 1, { log: true });
    expect(r.log!.filter((e) => e.team === 0).map((e) => e.action)).toEqual(["big", "small", "small"]);
  });

  it("skillsReadyAtStart=false starts skills on full cooldown", () => {
    const a = fighter({ skills: [skill({ cooldownMs: 2000 })] });
    const r = simulateBattle(duel(a, fighter({ hp: 1000, attack: 0 }), SUB, { skillsReadyAtStart: false, rules: { ...SUB, maxBattleTime: 3 } }), 1, { log: true });
    expect(r.log!.filter((e) => e.team === 0).map((e) => e.action)).toEqual(["basic", "s", "basic"]);
  });

  it("crit chance 0 never crits, 1 always crits (× multiplier)", () => {
    const never = runDuelBatch({ a: fighter({ critChance: 0 }), b: fighter({ attack: 0, hp: 50 }), rules: SUB, skillsReadyAtStart: true }, 7, 50);
    expect(never.damageA.every((d) => d === 50)).toBe(true);
    const always = simulateBattle(duel(fighter({ critChance: 1, critMultiplier: 2 }), fighter({ attack: 0, hp: 50 })), 3, { log: true });
    expect(always.log!.filter((e) => e.team === 0).every((e) => e.crit && e.damage === 20)).toBe(true);
  });

  it("skills with canCrit=false never crit even at crit chance 1", () => {
    const a = fighter({ critChance: 1, skills: [skill({ canCrit: false, cooldownMs: 0, effects: [{ kind: "damage", multiplier: 1 }] })] });
    const r = simulateBattle(duel(a, fighter({ attack: 0, hp: 30 })), 1, { log: true });
    expect(r.log!.some((e) => e.crit)).toBe(false);
  });
});

describe("simultaneous actions, draws and termination", () => {
  it("mutual kill in the same tick is a draw (simultaneousDeath)", () => {
    const r = simulateBattle(duel(fighter({ hp: 10, attack: 10 }), fighter({ hp: 10, attack: 10 })), 1);
    expect(r.winner).toBe(null);
    expect(r.reason).toBe("simultaneousDeath");
    expect(r.durationMs).toBe(1000);
  });

  it("an attacker killed in a tick still lands its hit (order does not decide survival)", () => {
    const a = fighter({ hp: 5, attack: 10 });
    const b = fighter({ hp: 50, attack: 10 });
    const r = simulateBattle(duel(a, b), 1);
    expect(r.winner).toBe(1);
    expect(r.damageDealt[0][0]).toBe(10);
    // Swapping sides gives the mirrored outcome.
    const swapped = simulateBattle(duel(b, a), 1);
    expect(swapped.winner).toBe(0);
  });

  it("stops at maxBattleTime with a draw", () => {
    const r = simulateBattle(duel(fighter({ attack: 0 }), fighter({ attack: 0 }), { ...SUB, maxBattleTime: 10, maxEvents: 1e6 }), 1);
    expect(r).toMatchObject({ winner: null, reason: "maxBattleTime", durationMs: 10_000 });
  });

  it("stops at maxEvents with a draw", () => {
    const r = simulateBattle(duel(fighter({ attack: 0 }), fighter({ attack: 0 }), { ...SUB, maxBattleTime: 1e6, maxEvents: 7 }), 1);
    expect(r.reason).toBe("maxEvents");
    expect(r.events).toBe(7);
  });

  it("a kill on exactly the last allowed event is still a win", () => {
    const r = simulateBattle(duel(fighter({ attack: 10 }), fighter({ hp: 20, attack: 0, attackIntervalMs: 99_999 })), 1, {});
    const capped = simulateBattle(duel(fighter({ attack: 10 }), fighter({ hp: 20, attack: 0, attackIntervalMs: 99_999 }), { ...SUB, maxEvents: 2 }), 1);
    expect(r.winner).toBe(0);
    expect(capped.winner).toBe(0);
  });
});

describe("determinism", () => {
  const sample = createSampleProject();
  const a = resolveCombatant(sample, "sample-char-assassin");
  const b = resolveCombatant(sample, "sample-char-bandit");
  if (!a.ok || !b.ok) throw new Error("sample should resolve");
  const inputs = { a: a.value, b: b.value, rules: sample.rules, skillsReadyAtStart: true };

  it("same master seed → identical batch", () => {
    expect(runDuelBatch(inputs, 42, 200)).toEqual(runDuelBatch(inputs, 42, 200));
  });

  it("different master seed → different batch", () => {
    expect(runDuelBatch(inputs, 42, 200).damageA).not.toEqual(runDuelBatch(inputs, 43, 200).damageA);
  });

  it("any single battle can be replayed alone and matches the batch", () => {
    const batch = runDuelBatch(inputs, 99, 500);
    const replay = runDuel(inputs, 99, 437, true);
    expect(replay.durationMs).toBe(batch.durationMs[437]);
    expect(replay.damageDealt[0][0]).toBe(batch.damageA[437]);
    expect(replay.log!.length).toBe(replay.events);
  });

  it("PRNG is uniform-ish and derived seeds differ", () => {
    const rng = mulberry32(123);
    let sum = 0;
    for (let i = 0; i < 20_000; i++) sum += rng();
    expect(Math.abs(sum / 20_000 - 0.5) < 0.01).toBe(true);
    const seeds = new Set(Array.from({ length: 1000 }, (_, i) => deriveSeed(1, i)));
    expect(seeds.size).toBe(1000);
  });
});

describe("invalid input", () => {
  it("refuses characters with invalid stats or broken skills", () => {
    const p = createProject({ name: "T" });
    const bad = createCharacter({ name: "Bad", hp: 0, critChance: 2 });
    const s = createSkill({ cooldown: -1 });
    p.skills.push(s);
    p.characters.push({ ...bad, skillIds: [s.id] });
    const r = resolveCombatant(p, bad.id);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.includes("hp"))).toBe(true);
      expect(r.errors.some((e) => e.includes("cooldown"))).toBe(true);
    }
    expect(resolveCombatant(p, "missing").ok).toBe(false);
  });
});
