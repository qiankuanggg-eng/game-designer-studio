import { describe, expect, it } from "vitest";
import { emptyBalanceTargets } from "@/domain/defaults";
import { createSampleProject } from "@/domain/sample";
import { createSnapshot, diffVersions, snapshotAsProject } from "@/domain/versions";
import { summarizeDuel } from "../analysis";
import { runDuel, runDuelBatch } from "../duel";
import { csvCell, runToCsv, runToJson } from "../export";
import { evaluateBalance, hintText } from "../hints";
import { registerZh } from "@/i18n/core";
import { zh } from "@/i18n/zh";
import { resolveCombatant } from "../resolve";
import type { DuelRun } from "../run";

describe("version snapshots", () => {
  it("are deep-frozen copies, unaffected by later project edits", () => {
    const p = createSampleProject();
    const s = createSnapshot(p, "v1", "1.0.0");
    expect(Object.isFrozen(s)).toBe(true);
    expect(Object.isFrozen(s.characters[0])).toBe(true);
    expect(Object.isFrozen(s.characters[0]!.skillIds)).toBe(true);
    expect(() => {
      (s.characters[0] as { hp: number }).hp = 1;
    }).toThrow();
    p.characters[0]!.hp = 1;
    expect(s.characters[0]!.hp).toBe(1050);
  });

  it("snapshotAsProject gives a mutable copy that simulates the old data", () => {
    const p = createSampleProject();
    const s = createSnapshot(p, "v1", "1.0.0");
    const edited = { ...p, characters: p.characters.map((c) => (c.id === "sample-char-guardian" ? { ...c, defense: 0 } : c)) };
    const old = snapshotAsProject(edited, s);
    const g = resolveCombatant(old, "sample-char-guardian");
    expect(g.ok && g.value.defense).toBe(70);
  });
});

describe("version diff", () => {
  it("reports rule, character and skill changes field by field", () => {
    const p = createSampleProject();
    const before = createSnapshot(p, "before", "1.0.0");
    const after = structuredClone(p);
    after.rules.damageFormula = "ratio";
    after.characters.find((c) => c.id === "sample-char-guardian")!.defense = 55;
    after.characters = after.characters.filter((c) => c.id !== "sample-char-bandit");
    after.skills.find((s) => s.id === "sample-skill-shadow-needle")!.cooldown = 2;
    const d = diffVersions(before, after);
    expect(d.identical).toBe(false);
    expect(d.rules).toEqual([{ field: "damageFormula", before: "subtractive", after: "ratio" }]);
    // Order follows the "before" roster: Swordsman, Bandit, Assassin, Guardian.
    expect(d.characters).toEqual([
      { id: "sample-char-bandit", name: "Bandit", status: "removed", changes: [] },
      { id: "sample-char-guardian", name: "Guardian", status: "changed", changes: [{ field: "defense", before: 70, after: 55 }] },
    ]);
    expect(d.skills).toEqual([{ id: "sample-skill-shadow-needle", name: "Shadow Needle", status: "changed", changes: [{ field: "cooldown", before: 3, after: 2 }] }]);
  });

  it("identical versions have no changes; skill order changes show names", () => {
    const p = createSampleProject();
    expect(diffVersions(p, p).identical).toBe(true);
    const after = structuredClone(p);
    after.characters.find((c) => c.id === "sample-char-assassin")!.skillIds.reverse();
    const d = diffVersions(p, after);
    expect(d.characters[0]!.changes[0]).toEqual({ field: "skillIds", before: ["Heartpiercer", "Shadow Needle"], after: ["Shadow Needle", "Heartpiercer"] });
  });
});

describe("balance hints", () => {
  const mk = (a: number, b: number, d: number) =>
    summarizeDuel({
      outcome: [...Array(a).fill(0), ...Array(b).fill(1), ...Array(d).fill(2)],
      durationMs: Array(a + b + d).fill(20_000),
      damageA: Array(a + b + d).fill(1),
      damageB: Array(a + b + d).fill(1),
      drawReason: [...Array(a + b).fill(""), ...Array(d).fill("maxBattleTime")],
    });
  const ctx = { aId: "a", bId: "b", aName: "A", isComplete: true };

  it("never assumes a target: no target → info, no judgement", () => {
    const h = evaluateBalance(mk(900, 100, 0), emptyBalanceTargets(), ctx);
    expect(h).toHaveLength(1);
    expect(h[0]!.level).toBe("info");
    expect(hintText(h[0]!).basis).toMatch(/50% is not assumed/);
    registerZh(zh);
    expect(hintText(h[0]!, "zh").basis).toBe("未设目标（不会默认 50% 为最优）");
  });

  it("warns only when the whole interval is outside, and names its basis", () => {
    const t = { ...emptyBalanceTargets(), winRate: { min: 0.45, max: 0.55 } };
    const above = evaluateBalance(mk(700, 300, 0), t, ctx)[0]!;
    expect(above.level).toBe("warn");
    expect(hintText(above).basis).toMatch(/95% interval/);
    expect(hintText(above).basis).toMatch(/project default target 45\.0%–55\.0%/);
    expect(evaluateBalance(mk(500, 500, 0), t, ctx)[0]!.level).toBe("ok");
    // 56/100: point estimate above max but interval crosses it → inconclusive, not a warning.
    expect(evaluateBalance(mk(56, 44, 0), t, ctx)[0]!.level).toBe("info");
  });

  it("matchup targets override the project default (e.g. a designed counter)", () => {
    const t = { ...emptyBalanceTargets(), winRate: { min: 0.45, max: 0.55 }, matchups: [{ aId: "a", bId: "b", winRate: { min: 0.6, max: 0.75 }, note: "counter" }] };
    const h = evaluateBalance(mk(680, 320, 0), t, ctx)[0]!;
    expect(h.level).toBe("ok");
    expect(hintText(h).basis).toMatch(/matchup target/);
  });

  it("draw-rate and duration targets", () => {
    const t = { ...emptyBalanceTargets(), maxDrawRate: 0.05, durationS: { min: 5, max: 15 } };
    const h = evaluateBalance(mk(400, 400, 200), t, ctx);
    const by = (m: string) => h.find((x) => hintText(x).metric === m)!;
    expect(by("Draw rate").level).toBe("warn");
    expect(hintText(by("Draw rate")).message).toMatch(/maxBattleTime/);
    expect(by("Battle duration").level).toBe("warn");
  });
});

describe("export", () => {
  const p = createSampleProject();
  const a = resolveCombatant(p, "sample-char-swordsman");
  const b = resolveCombatant(p, "sample-char-bandit");
  if (!a.ok || !b.ok) throw new Error();
  const inputs = { a: a.value, b: b.value, rules: p.rules, skillsReadyAtStart: true };
  const run: DuelRun = {
    id: "r",
    projectId: p.id,
    kind: "duel",
    createdAt: "2026-01-01T00:00:00Z",
    engineVersion: "1.0.0",
    config: { aId: "a", bId: "b", aName: "Swordsman", bName: "Bandit", battles: 50, masterSeed: 3, skillsReadyAtStart: true },
    source: { type: "current" },
    inputs,
    requested: 50,
    completed: 50,
    isComplete: true,
    battles: runDuelBatch(inputs, 3, 50),
  };

  it("CSV has a header plus one row per battle, with replayable seeds", () => {
    const lines = runToCsv(run).trim().split("\n");
    expect(lines).toHaveLength(51);
    expect(lines[0]).toBe("battle,battle_seed,outcome,winner,duration_s,damage_Swordsman,damage_Bandit,draw_reason");
    const [, seed, , , dur] = lines[8]!.split(",");
    expect(Number(dur)).toBeCloseTo(runDuel(inputs, 3, 7).durationMs / 1000, 3);
    expect(Number(seed) > 0).toBe(true);
  });

  it("escapes CSV cells and JSON includes summary + completeness", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    const j = JSON.parse(runToJson(run)) as { isComplete: boolean; summary: { n: number }; masterSeed: number };
    expect(j).toMatchObject({ isComplete: true, masterSeed: 3 });
    expect(j.summary.n).toBe(50);
  });
});

describe("diff display", () => {
  it("renders effect changes readably (regression: showed [object Object])", async () => {
    const { showDiffValue } = await import("@/features/versions/VersionsView");
    expect(showDiffValue([{ type: "damage", multiplier: 0.7 }, { type: "trueDamage", multiplier: 0.7 }])).toBe("damage ×0.7, true damage ×0.7");
    expect(showDiffValue([{ type: "armorBreak", amount: 20, duration: 4 }])).toBe("armor break −20 DEF for 4s");
    expect(showDiffValue({ min: 0.4, max: 0.6 })).toBe("min: 0.4, max: 0.6");
    expect(showDiffValue([])).toBe("none");
    expect(showDiffValue(["Heartpiercer", "Shadow Needle"])).toBe("Heartpiercer, Shadow Needle");
  });
});
