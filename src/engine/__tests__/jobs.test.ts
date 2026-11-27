import { describe, expect, it } from "vitest";
import { createSampleProject } from "@/domain/sample";
import { runDuelBatch } from "../duel";
import { runJob } from "../jobs";
import { resolveCombatant } from "../resolve";

const p = createSampleProject();
const a = resolveCombatant(p, "sample-char-swordsman");
const b = resolveCombatant(p, "sample-char-bandit");
if (!a.ok || !b.ok) throw new Error();
const inputs = { a: a.value, b: b.value, rules: p.rules, skillsReadyAtStart: true };
const instant = () => Promise.resolve();

describe("chunked job runner", () => {
  it("reports progress and matches the synchronous batch exactly", async () => {
    const progress: number[] = [];
    const r = await runJob({ kind: "duel", inputs, masterSeed: 5, battles: 1000 }, { chunkSize: 300, onProgress: (c) => progress.push(c), yieldFn: instant });
    expect(progress).toEqual([300, 600, 900, 1000]);
    expect(r.isComplete).toBe(true);
    expect(r.battles).toEqual(runDuelBatch(inputs, 5, 1000));
  });

  it("cancellation returns a partial result flagged incomplete, consistent with the full run", async () => {
    let calls = 0;
    const r = await runJob(
      { kind: "duel", inputs, masterSeed: 5, battles: 1000 },
      { chunkSize: 100, isCancelled: () => calls >= 3, onProgress: () => void calls++, yieldFn: instant },
    );
    expect(r.isComplete).toBe(false);
    expect(r.completed).toBe(300);
    expect(r.requested).toBe(1000);
    expect(r.battles.outcome).toHaveLength(300);
    // The completed prefix is identical to the first 300 battles of a full run.
    expect(r.battles.damageA).toEqual(runDuelBatch(inputs, 5, 300).damageA);
  });
});
