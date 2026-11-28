import { describe, expect, it } from "vitest";
import { createSkill, DEFAULT_RULES } from "@/domain/defaults";
import { exportProjectJson, parseProjectJson } from "@/domain/io";
import { createSampleProject } from "@/domain/sample";
import type { CombatRules } from "@/domain/types";
import { validateSkill } from "@/domain/validation";
import { simulateBattle } from "../battle";
import { runDuelBatch } from "../duel";
import { resolveCombatant, toEngineSkill } from "../resolve";
import type { BattleSetup, EngineCombatant, EngineSkill } from "../types";

const SUB: CombatRules = { ...DEFAULT_RULES, damageFormula: "subtractive", maxBattleTime: 10 };
const f = (over: Partial<EngineCombatant> = {}): EngineCombatant => ({ id: "f", name: "F", hp: 10_000, attack: 50, defense: 0, attackIntervalMs: 1000, critChance: 0, critMultiplier: 2, skills: [], ...over });
const sk = (over: Partial<EngineSkill>): EngineSkill => ({ id: "s", name: "S", cooldownMs: 0, canCrit: true, effects: [], ...over });
const duel = (a: EngineCombatant, b: EngineCombatant, rules = SUB): BattleSetup => ({ teams: [[a], [b]], rules, skillsReadyAtStart: true });
const hitsBy = (setup: BattleSetup, team = 0) => simulateBattle(setup, 1, { log: true }).log!.filter((e) => e.team === team);

describe("true damage", () => {
  it("ignores defense entirely, floors at 1, and crits multiply it", () => {
    const a = f({ skills: [sk({ effects: [{ kind: "trueDamage", multiplier: 1.2 }] })] });
    expect(hitsBy(duel(a, f({ attack: 0, defense: 500 })))[0]!.damage).toBe(60);
    const tiny = f({ attack: 0.1, skills: [sk({ effects: [{ kind: "trueDamage", multiplier: 1 }] })] });
    expect(hitsBy(duel(tiny, f({ attack: 0 })))[0]!.damage).toBe(1);
    const critter = f({ critChance: 1, skills: [sk({ effects: [{ kind: "trueDamage", multiplier: 1 }] })] });
    expect(hitsBy(duel(critter, f({ attack: 0, defense: 999 })))[0]!.damage).toBe(100);
  });
});

describe("armor break", () => {
  // Breaker: skill at t=1000 (−30 DEF for 2.5 s), then basic attacks. Target DEF 40, attack 50.
  const breaker = (amount = 30, durationMs = 2500, cooldownMs = 99_000) =>
    f({ skills: [sk({ id: "break", cooldownMs, effects: [{ kind: "armorBreak", amount, durationMs }] })] });

  it("applies at the end of its tick, lasts its duration, then expires", () => {
    const log = hitsBy(duel(breaker(), f({ attack: 0, defense: 40 })));
    // t=1000: the skill itself deals 0 (pure debuff) and the break lands after the tick.
    expect(log[0]).toMatchObject({ t: 1000, damage: 0, armorBreak: { amount: 30, durationMs: 2500 } });
    // t=2000, 3000: DEF 40 − 30 = 10 → 50 − 10 = 40. t=4000 (≥ 1000 + 2500): expired → 50 − 40 = 10.
    expect(log.slice(1, 4).map((e) => e.damage)).toEqual([40, 40, 10]);
  });

  it("re-applying the same skill refreshes instead of stacking", () => {
    const log = hitsBy(duel(breaker(30, 5000, 1000), f({ attack: 0, defense: 40 })));
    // Skill every action (cooldown 1 s), so no basic attacks: verify via a second skill-less attacker instead.
    expect(log.every((e) => e.action === "break")).toBe(true);
    const team: BattleSetup = {
      teams: [[breaker(30, 5000, 1000), f({ id: "hitter", attack: 50 })], [f({ attack: 0, defense: 40 })]],
      rules: SUB,
      skillsReadyAtStart: true,
    };
    const hitter = simulateBattle(team, 1, { log: true }).log!.filter((e) => e.team === 0 && e.actor === 1);
    // t=1000 the break isn't active yet (40 DEF → 10); afterwards a single 30 break (→ 40), never 60.
    expect(hitter.slice(0, 4).map((e) => e.damage)).toEqual([10, 40, 40, 40]);
  });

  it("breaks from different skills add up, and defense floors at 0", () => {
    const two = f({
      skills: [
        sk({ id: "b1", cooldownMs: 99_000, effects: [{ kind: "armorBreak", amount: 30, durationMs: 9000 }] }),
        sk({ id: "b2", cooldownMs: 99_000, effects: [{ kind: "armorBreak", amount: 30, durationMs: 9000 }] }),
      ],
    });
    const log = hitsBy(duel(two, f({ attack: 0, defense: 40 })));
    // t=1000 b1, t=2000 b2, t=3000 basic vs DEF max(0, 40 − 60) = 0 → 50.
    expect(log.map((e) => e.action).slice(0, 3)).toEqual(["b1", "b2", "basic"]);
    expect(log[2]!.damage).toBe(50);
  });

  it("the ratio formula uses the reduced defense too", () => {
    const rules = { ...DEFAULT_RULES, damageFormula: "ratio" as const, ratioK: 100, maxBattleTime: 3 };
    const log = hitsBy(duel(breaker(50, 5000), f({ attack: 0, defense: 100 }), rules));
    expect(log[1]!.damage).toBeCloseTo((50 * 100) / (100 + 50), 10);
  });
});

describe("compatibility and data", () => {
  it("damage-only data gives exactly the engine 1.0.0 results (pinned)", () => {
    const p = createSampleProject();
    const a = resolveCombatant(p, "sample-char-swordsman");
    const b = resolveCombatant(p, "sample-char-bandit");
    if (!a.ok || !b.ok) throw new Error();
    const r = runDuelBatch({ a: a.value, b: b.value, rules: p.rules, skillsReadyAtStart: true }, 7, 2000);
    // Values recorded from engine 1.0.0 before the effect changes.
    expect(r.outcome.filter((o) => o === 0).length).toBe(823);
    expect(r.durationMs.reduce((x, y) => x + y, 0)).toBe(22_623_500);
    expect(r.damageA.reduce((x, y) => x + y, 0).toFixed(6)).toBe("1631870.720000");
  });

  it("validates, resolves and round-trips the new effects", () => {
    const s = createSkill({ effects: [{ type: "trueDamage", multiplier: 0.5 }, { type: "armorBreak", amount: 20, duration: 3 }] });
    expect(validateSkill(s)).toEqual([]);
    expect(validateSkill({ ...s, effects: [{ type: "armorBreak", amount: -1, duration: 0 }] }).map((i) => i.field)).toEqual(["effects.0.amount", "effects.0.duration"]);
    expect(toEngineSkill(s).effects).toEqual([{ kind: "trueDamage", multiplier: 0.5 }, { kind: "armorBreak", amount: 20, durationMs: 3000 }]);
    const p = createSampleProject();
    p.skills.push(s);
    const back = parseProjectJson(exportProjectJson(p));
    expect(back.ok && back.value.project.skills.at(-1)).toEqual(s);
  });
});

describe("case study option C (docs/CASE_STUDY.md)", () => {
  const base = createSampleProject();
  const fixed = structuredClone(base);
  fixed.skills.find((s) => s.id === "sample-skill-shadow-needle")!.effects = [{ type: "damage", multiplier: 0.7 }, { type: "trueDamage", multiplier: 0.7 }];
  fixed.skills.find((s) => s.id === "sample-skill-heartpiercer")!.effects = [{ type: "damage", multiplier: 0.7 }, { type: "trueDamage", multiplier: 2.3 }];
  const wins = (p: typeof base, a: string, b: string) => {
    const A = resolveCombatant(p, a);
    const B = resolveCombatant(p, b);
    if (!A.ok || !B.ok) throw new Error();
    return runDuelBatch({ a: A.value, b: B.value, rules: p.rules, skillsReadyAtStart: true }, 20261127, 2000).outcome.filter((o) => o === 0).length;
  };

  it("splitting into normal + true damage leaves every lower-armor matchup exactly unchanged", () => {
    for (const [a, b] of [
      ["sample-char-swordsman", "sample-char-assassin"],
      ["sample-char-assassin", "sample-char-bandit"],
    ])
      expect(wins(fixed, a!, b!)).toBe(wins(base, a!, b!));
  });

  it("and moves Guardian vs Assassin from 100% into the 55–70% target", () => {
    expect(wins(base, "sample-char-guardian", "sample-char-assassin")).toBe(2000);
    const w = wins(fixed, "sample-char-guardian", "sample-char-assassin") / 2000;
    expect(w > 0.55 && w < 0.7).toBe(true);
  });
});
