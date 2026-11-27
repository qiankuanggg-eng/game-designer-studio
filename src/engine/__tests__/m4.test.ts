import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, zeroMods } from "@/domain/defaults";
import { exportProjectJson, parseProjectJson } from "@/domain/io";
import { CURRENT_SCHEMA_VERSION } from "@/domain/migrations";
import * as ops from "@/domain/operations";
import { createSampleProject } from "@/domain/sample";
import { parseProjectDocument } from "@/domain/schema";
import type { CombatRules } from "@/domain/types";
import { affordability, emptyEncounterBatch, runEncounterChunk, runEncounterOnce, summarizeEncounter, type EncounterInputs } from "../encounter";
import { runJob } from "../jobs";
import { effectiveStats, resolveCombatant, resolveEncounter } from "../resolve";
import type { EngineCombatant } from "../types";

const SUB: CombatRules = { ...DEFAULT_RULES, damageFormula: "subtractive" };
const f = (over: Partial<EngineCombatant> = {}): EngineCombatant => ({ id: "x", name: "X", hp: 100, attack: 10, defense: 0, attackIntervalMs: 1000, critChance: 0, critMultiplier: 2, skills: [], ...over });
function unwrap<T>(r: { ok: true; value: T } | { ok: false; errors: string[] }): T {
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.value;
}

describe("equipment", () => {
  it("modifiers stack additively into effective stats used by the engine", () => {
    let p = createSampleProject();
    p = unwrap(ops.equipItem(p, "sample-char-swordsman", "sample-item-iron-vambraces"));
    p = unwrap(ops.equipItem(p, "sample-char-swordsman", "sample-item-tempered-blade"));
    const c = p.characters.find((x) => x.id === "sample-char-swordsman")!;
    expect(effectiveStats(c, p)).toMatchObject({ defense: 50, attack: 76, critChance: 0.15000000000000002 });
    const e = unwrap(resolveCombatant(p, c.id));
    expect([e.defense, e.attack]).toEqual([50, 76]);
    expect(ops.equipItem(p, c.id, "sample-item-iron-vambraces").ok).toBe(false);
  });

  it("gear that makes effective stats invalid is refused with an explanation", () => {
    let p = createSampleProject();
    p = unwrap(ops.addItem(p, { id: "cursed", name: "Cursed Charm", description: "", slot: "", cost: 0, mods: { ...zeroMods(), critChance: 0.9 } }));
    p = unwrap(ops.equipItem(p, "sample-char-assassin", "cursed"));
    const r = resolveCombatant(p, "sample-char-assassin");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/with equipment: critChance/);
  });

  it("deleting an equipped item needs confirmation and unequips it everywhere", () => {
    let p = unwrap(ops.equipItem(createSampleProject(), "sample-char-bandit", "sample-item-ginseng-root"));
    expect(ops.findItemReferences(p, "sample-item-ginseng-root")).toEqual([{ characterId: "sample-char-bandit", characterName: "Bandit" }]);
    expect(ops.deleteItem(p, "sample-item-ginseng-root").ok).toBe(false);
    p = unwrap(ops.deleteItem(p, "sample-item-ginseng-root", { removeReferences: true }));
    expect(p.characters.find((c) => c.id === "sample-char-bandit")!.equipmentIds).toEqual([]);
  });
});

describe("encounter engine", () => {
  const base = (over: Partial<EncounterInputs> = {}): EncounterInputs => ({
    hero: f({ id: "h", name: "Hero", hp: 100, attack: 10 }),
    waves: [
      { name: "W1", reward: 5, enemies: [f({ hp: 30, attack: 10 })] },
      { name: "W2", reward: 7, enemies: [f({ hp: 30, attack: 10 }), f({ hp: 30, attack: 10 })] },
    ],
    healBetweenWaves: 0,
    rules: SUB,
    skillsReadyAtStart: true,
    ...over,
  });

  it("carries HP between waves, awards gold, and multiple enemies attack together", () => {
    const r = runEncounterOnce(base(), 1, 0);
    // W1: hero kills enemy at t=3s, taking 3 hits of 10 (simultaneous last tick included) → 70 HP.
    expect(r.hpAfterWave[0]).toBe(70);
    // W2 starts at 70: two enemies hit for 20/s; hero needs 6 s to kill both (3 s each, sequentially) → takes 30+... → dies.
    expect(r.wavesCleared).toBe(1);
    expect(r.end).toBe("defeated");
    expect(r.gold).toBe(5);
  });

  it("healing between waves can turn a loss into a clear", () => {
    const r = runEncounterOnce(base({ healBetweenWaves: 1, hero: f({ id: "h", name: "Hero", hp: 100, attack: 15 }) }), 1, 0);
    expect(r.end).toBe("cleared");
    expect(r.gold).toBe(12);
    expect(r.wavesCleared).toBe(2);
  });

  it("is deterministic per run and replayable alone", () => {
    const sample = createSampleProject();
    const inputs = unwrap(resolveEncounter(sample, "sample-encounter-mountain-road"));
    const batch = emptyEncounterBatch(inputs.waves.length);
    runEncounterChunk(inputs, 77, 0, 300, batch);
    const again = emptyEncounterBatch(inputs.waves.length);
    runEncounterChunk(inputs, 77, 0, 300, again);
    expect(batch).toEqual(again);
    const one = runEncounterOnce(inputs, 77, 123, true);
    expect(one.gold).toBe(batch.gold[123]);
    expect(one.battles!.length).toBe(Math.min(inputs.waves.length, one.wavesCleared + 1));
  });

  it("summary: survival is monotone, conditional clear rates use 'reached' as denominator", () => {
    const b = { wavesCleared: [0, 1, 1, 2, 2, 2], gold: [0, 5, 5, 12, 12, 12], durationMs: [1, 1, 1, 1, 1, 1], end: ["defeated", "defeated", "maxBattleTime", "cleared", "cleared", "cleared"] as const, hpAfterSum: [500, 150] };
    const s = summarizeEncounter({ ...b, end: [...b.end] }, [{ name: "W1", reward: 5 }, { name: "W2", reward: 7 }]);
    expect(s.waves.map((w) => [w.reached, w.cleared])).toEqual([[6, 5], [5, 3]]);
    expect(s.waves[1]!.clearGivenReached.p).toBe(3 / 5);
    expect(s.waves.map((w) => w.survival.p)).toEqual([5 / 6, 3 / 6]);
    expect(s.fullClear.k).toBe(3);
    expect(s.waves[0]!.meanHpAfter).toBe(100);
    expect(s.ends.maxBattleTime).toBe(1);
    expect(s.meanGold).toBe(46 / 6);
  });

  it("runs as a chunked job with cancellation", async () => {
    const inputs = base({ healBetweenWaves: 0.5 });
    let n = 0;
    const r = await runJob({ kind: "encounter", inputs, masterSeed: 1, battles: 500 }, { chunkSize: 100, onProgress: () => void n++, isCancelled: () => n >= 2, yieldFn: () => Promise.resolve() });
    expect(r.isComplete).toBe(false);
    expect(r.completed).toBe(200);
    expect(r.batch.gold).toHaveLength(200);
  });
});

describe("economy", () => {
  it("expected runs to afford = cost / mean gold; single-run probability uses a Wilson interval", () => {
    const a = affordability([0, 50, 100, 150], 100);
    expect(a.meanGold).toBe(75);
    expect(a.expectedRuns).toBeCloseTo(100 / 75);
    expect(a.pSingleRun).toMatchObject({ k: 2, n: 4, p: 0.5 });
    expect(affordability([0, 0], 10).expectedRuns).toBe(Infinity);
    expect(affordability([5], 0).expectedRuns).toBe(0);
  });
});

describe("schema v3", () => {
  it("migrates a v2 file: empty items/encounters and equipment lists", () => {
    const v2 = JSON.parse(exportProjectJson(createSampleProject())) as { schemaVersion: number; project: Record<string, unknown> & { characters: Record<string, unknown>[] } };
    v2.schemaVersion = 2;
    delete v2.project.items;
    delete v2.project.encounters;
    for (const c of v2.project.characters) delete c.equipmentIds;
    const r = parseProjectDocument(v2);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.value.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(r.value.project.items).toEqual([]);
    expect(r.value.project.encounters).toEqual([]);
    expect(r.value.project.characters.every((c) => c.equipmentIds.length === 0)).toBe(true);
  });

  it("round-trips items and encounters, and rejects dangling references", () => {
    const p = createSampleProject();
    const back = parseProjectJson(exportProjectJson(p));
    expect(back.ok && back.value.project).toEqual(p);
    const doc = JSON.parse(exportProjectJson(p)) as { project: { encounters: { waves: { enemyIds: string[] }[] }[]; characters: { equipmentIds: string[] }[] } };
    doc.project.encounters[0]!.waves[0]!.enemyIds = ["ghost"];
    doc.project.characters[0]!.equipmentIds = ["no-such-item"];
    const r = parseProjectJson(JSON.stringify(doc));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.includes('missing character "ghost"'))).toBe(true);
      expect(r.errors.some((e) => e.includes("no-such-item"))).toBe(true);
    }
  });

  it("deleting a character removes it from waves and clears it as hero", () => {
    let p = createSampleProject();
    expect(createSampleProject().encounters[0]!.waves.flatMap((w) => w.enemyIds).filter((id) => id === "sample-char-thug")).toHaveLength(4);
    p = unwrap(ops.deleteCharacter(p, "sample-char-thug"));
    const e = p.encounters[0]!;
    expect(e.waves.flatMap((w) => w.enemyIds).includes("sample-char-thug")).toBe(false);
    expect(ops.findCharacterEncounterRefs(createSampleProject(), "sample-char-thug")).toEqual([{ encounterId: e.id, name: e.name, asHero: false, waves: 3 }]);
    p = unwrap(ops.deleteCharacter(p, "sample-char-swordsman"));
    expect(p.encounters[0]!.heroId).toBe("");
    expect(resolveEncounter(p, e.id).ok).toBe(false);
  });
});
