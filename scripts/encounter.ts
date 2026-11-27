/**
 * Runs the sample encounter with the real engine, with and without items equipped on the hero.
 * Usage: npx tsx scripts/encounter.ts [runs] [masterSeed]
 */
import * as ops from "../src/domain/operations";
import { createSampleProject } from "../src/domain/sample";
import { affordability, emptyEncounterBatch, runEncounterChunk, summarizeEncounter } from "../src/engine/encounter";
import { resolveEncounter } from "../src/engine/resolve";

const runs = Number(process.argv[2] ?? 10000);
const seed = Number(process.argv[3] ?? 20261127);
const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const base = createSampleProject();
const loadouts: [string, string[]][] = [["no gear", []], ["Iron Vambraces", ["sample-item-iron-vambraces"]], ["Tempered Blade", ["sample-item-tempered-blade"]], ["Ginseng", ["sample-item-ginseng-root"]]];
for (const [label, items] of loadouts) {
  let p = base;
  for (const it of items) { const r = ops.equipItem(p, "sample-char-swordsman", it); if (!r.ok) throw new Error(r.errors.join()); p = r.value; }
  const inputs = resolveEncounter(p, "sample-encounter-mountain-road");
  if (!inputs.ok) throw new Error(inputs.errors.join());
  const b = emptyEncounterBatch(inputs.value.waves.length);
  runEncounterChunk(inputs.value, seed, 0, runs, b);
  const s = summarizeEncounter(b, inputs.value.waves);
  console.log(`\n${label}: full clear ${pct(s.fullClear.p)} [${pct(s.fullClear.ci.lo)}–${pct(s.fullClear.ci.hi)}], mean gold ${s.meanGold.toFixed(1)}, mean waves ${s.meanWavesCleared.toFixed(2)}`);
  for (const w of s.waves) console.log(`  ${w.name.padEnd(14)} reached ${String(w.reached).padStart(5)}  clear|reached ${pct(w.clearGivenReached.p).padStart(6)}  survival ${pct(w.survival.p).padStart(6)}  meanHP ${w.meanHpAfter?.toFixed(0) ?? "-"}`);
  if (label === "no gear") for (const it of base.items) { const a = affordability(b.gold, it.cost); console.log(`  afford ${it.name} (${it.cost}g): ~${a.expectedRuns.toFixed(1)} runs; single run enough ${pct(a.pSingleRun.p)}`); }
}
