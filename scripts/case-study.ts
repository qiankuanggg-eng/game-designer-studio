/**
 * Case study: "Guardian beats Assassin too hard → tune → A/B verify".
 * Every number in docs/CASE_STUDY.md comes from this script (real engine, fixed seeds).
 * Usage: npx tsx scripts/case-study.ts
 */
import { createSampleProject } from "../src/domain/sample";
import type { Project } from "../src/domain/types";
import { compareRates, summarizeDuel } from "../src/engine/analysis";
import { runDuelBatch } from "../src/engine/duel";
import { resolveCombatant } from "../src/engine/resolve";

const SEED = 20261127;
const N = 10000;
const pct = (p: number) => `${(p * 100).toFixed(1)}%`;

function duel(p: Project, a: string, b: string, n = N, seed = SEED) {
  const A = resolveCombatant(p, a), B = resolveCombatant(p, b);
  if (!A.ok || !B.ok) throw new Error("resolve failed");
  return summarizeDuel(runDuelBatch({ a: A.value, b: B.value, rules: p.rules, skillsReadyAtStart: true }, seed, n));
}
const line = (label: string, s: ReturnType<typeof summarizeDuel>) =>
  `${label.padEnd(34)} ${pct(s.winA.p).padStart(6)}  [${pct(s.winA.ci.lo)}–${pct(s.winA.ci.hi)}]  draws ${pct(s.draw.p)}  mean ${s.meanDurationS.toFixed(1)}s`;

const G = "sample-char-guardian", A = "sample-char-assassin";
const base = createSampleProject();
console.log(`Seed ${SEED}. 10,000 battles per row, except the parameter sweeps in sections 2–3 (4,000). Rates are for the first-named character (side A).\n`);
console.log("1) Baseline");
console.log(line("Guardian vs Assassin", duel(base, G, A)));

console.log("\n2) Lever A — lower Guardian defense (4,000 battles per row)");
for (const def of [70, 65, 60, 55, 50, 49, 48, 47, 46, 45]) {
  const p = structuredClone(base); p.characters.find((c) => c.id === G)!.defense = def;
  console.log(line(`Guardian DEF ${def}`, duel(p, G, A, 4000)));
}

console.log("\n3) Lever B — raise Shadow Needle multiplier, Assassin's fast skill (4,000 battles per row)");
for (const m of [1.4, 1.6, 1.8, 1.9, 2.0, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6]) {
  const p = structuredClone(base); p.skills.find((s) => s.id === "sample-skill-shadow-needle")!.effects = [{ type: "damage", multiplier: m }];
  console.log(line(`Needle ×${m}`, duel(p, G, A, 4000)));
}

// ---------------------------------------------------------------------------
import { emptyEncounterBatch, runEncounterChunk, summarizeEncounter } from "../src/engine/encounter";
import { resolveEncounter } from "../src/engine/resolve";
import * as ops from "../src/domain/operations";

const withDef = (p: Project, d: number) => { const q = structuredClone(p); q.characters.find((c) => c.id === G)!.defense = d; return q; };
const withNeedle = (p: Project, m: number) => { const q = structuredClone(p); q.skills.find((s) => s.id === "sample-skill-shadow-needle")!.effects = [{ type: "damage", multiplier: m }]; return q; };
const optA = withDef(base, 48);
const optB = withNeedle(base, 2.3);

console.log("\n4) Candidates hitting the 55–70% target (10,000 battles)");
console.log(line("A: Guardian DEF 70 → 48", duel(optA, G, A)));
console.log(line("B: Shadow Needle ×1.4 → ×2.3", duel(optB, G, A)));

console.log("\n5) Side effects on other designed matchups (10,000 battles each)");
const pairs: [string, string, string][] = [
  ["sample-char-bandit", G, "Bandit vs Guardian (Bandit should win)"],
  ["sample-char-swordsman", G, "Swordsman vs Guardian"],
  [A, "sample-char-bandit", "Assassin vs Bandit (Assassin should win)"],
  ["sample-char-swordsman", A, "Swordsman vs Assassin"],
];
for (const [a, b, label] of pairs) {
  const s0 = duel(base, a, b), sA = duel(optA, a, b), sB = duel(optB, a, b);
  console.log(`${label.padEnd(40)} base ${pct(s0.winA.p).padStart(6)} | A ${pct(sA.winA.p).padStart(6)} | B ${pct(sB.winA.p).padStart(6)}`);
}
// Encounter side effect: Shadow Needle is also the Hired Knife's skill.
const enc = (p: Project) => {
  const eq = ops.equipItem(p, "sample-char-swordsman", "sample-item-iron-vambraces");
  if (!eq.ok) throw new Error();
  const inputs = resolveEncounter(eq.value, "sample-encounter-mountain-road");
  if (!inputs.ok) throw new Error(inputs.errors.join());
  const b = emptyEncounterBatch(inputs.value.waves.length);
  runEncounterChunk(inputs.value, SEED, 0, N, b);
  return summarizeEncounter(b, inputs.value.waves);
};
const e0 = enc(base), eA = enc(optA), eB = enc(optB);
console.log(`Encounter full clear (hero + Iron Vambraces)  base ${pct(e0.fullClear.p)} | A ${pct(eA.fullClear.p)} | B ${pct(eB.fullClear.p)}  [B: ${pct(eB.fullClear.ci.lo)}–${pct(eB.fullClear.ci.hi)}]`);

console.log("\n6) Sensitivity — how far the result moves for a one-step change (10,000 battles per row)");
for (const d of [47, 48, 49]) console.log(line(`Guardian DEF ${d}`, duel(withDef(base, d), G, A)));
for (const m of [2.2, 2.3, 2.4]) console.log(line(`Needle ×${m}`, duel(withNeedle(base, m), G, A)));

console.log("\n7) Final A/B — same seed, 10,000 battles, before vs after (option A)");
const before = duel(base, G, A), after = duel(optA, G, A);
const cmp = compareRates(before.winA, after.winA);
console.log(line("Before (v1)", before));
console.log(line("After  (DEF 48)", after));
console.log(`Change ${(cmp.diff * 100).toFixed(1)} pts; intervals overlap: ${cmp.overlap ? "yes (may not be significant)" : "no (difference is likely real)"}`);
