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
// The sample originally shipped with the Hired Knife sharing Shadow Needle. Reproduce that coupling explicitly:
const coupled = (p: Project) => { const q = structuredClone(p); q.characters.find((c) => c.id === "sample-char-hired-knife")!.skillIds = ["sample-skill-shadow-needle"]; return q; };
const eBc = enc(coupled(optB));
console.log(`Encounter full clear (hero + Iron Vambraces)  base ${pct(e0.fullClear.p)} | A ${pct(eA.fullClear.p)} | B ${pct(eBc.fullClear.p)} with the original shared skill, ${pct(eB.fullClear.p)} after giving the Hired Knife its own skill`);

console.log("\n6) Sensitivity — how far the result moves for a one-step change (10,000 battles per row)");
for (const d of [47, 48, 49]) console.log(line(`Guardian DEF ${d}`, duel(withDef(base, d), G, A)));
for (const m of [2.2, 2.3, 2.4]) console.log(line(`Needle ×${m}`, duel(withNeedle(base, m), G, A)));

console.log("\n7) A/B for option A — same seed, 10,000 battles (shown for completeness; A is rejected in section 5)");
const before = duel(base, G, A), after = duel(optA, G, A);
const cmp = compareRates(before.winA, after.winA);
console.log(line("Before (v1)", before));
console.log(line("After  (DEF 48)", after));
console.log(`Change ${(cmp.diff * 100).toFixed(1)} pts; intervals overlap: ${cmp.overlap ? "yes (may not be significant)" : "no (difference is likely real)"}`);

// ---------------------------------------------------------------------------
// Engine 1.1: true damage / armor break. The fix.
// ---------------------------------------------------------------------------
const withAssassinSkills = (p: Project, needle: [number, number], heart: [number, number]) => {
  const q = structuredClone(p);
  q.skills.find((s) => s.id === "sample-skill-shadow-needle")!.effects = [{ type: "damage", multiplier: needle[0] }, { type: "trueDamage", multiplier: needle[1] }];
  q.skills.find((s) => s.id === "sample-skill-heartpiercer")!.effects = [{ type: "damage", multiplier: heart[0] }, { type: "trueDamage", multiplier: heart[1] }];
  return q;
};
const S = "sample-char-swordsman", Bn = "sample-char-bandit";

console.log("\n8) Engine 1.1 attempt: armor break on Heartpiercer (10,000 battles) — not Guardian-specific");
for (const [amt, dur] of [[35, 5], [40, 5], [45, 5]] as const) {
  const q = structuredClone(base);
  q.skills.find((s) => s.id === "sample-skill-heartpiercer")!.effects = [{ type: "damage", multiplier: 3 }, { type: "armorBreak", amount: amt, duration: dur }];
  const ga = duel(q, G, A), sa = duel(q, S, A), ab = duel(q, A, Bn);
  console.log(`Heartpiercer + break ${amt}/${dur}s`.padEnd(30), `G>A ${pct(ga.winA.p)} | Sw>A ${pct(sa.winA.p)} (base 84.6%) | A>B ${pct(ab.winA.p)} (base 76.5%)`);
}

console.log("\n9) Option C — split each Assassin skill into normal damage ×0.7 + true damage (rest): same total vs DEF < 37.8");
const optC = withAssassinSkills(base, [0.7, 0.7], [0.7, 2.3]);
const cGA = duel(optC, G, A);
console.log(line("C: Guardian vs Assassin", cGA));
console.log("Side effects (identical = same win count, same seed):");
for (const [a, b, label] of [...pairs, [G, A, "Guardian vs Assassin (target)"]] as [string, string, string][]) {
  const s0 = duel(base, a, b), sC = duel(optC, a, b);
  console.log(`  ${label.padEnd(40)} base ${pct(s0.winA.p).padStart(6)} | C ${pct(sC.winA.p).padStart(6)}  ${s0.winA.k === sC.winA.k ? "identical" : "changed"}`);
}
const eC = enc(optC);
console.log(`  Encounter full clear (hero + Iron Vambraces)  base ${pct(e0.fullClear.p)} | C ${pct(eC.fullClear.p)}  ${e0.fullClear.k === eC.fullClear.k ? "identical" : "changed"}`);

console.log("\n10) Sensitivity of option C — Heartpiercer normal part (10,000 battles)");
for (const h of [0.67, 0.7, 0.72, 0.75]) console.log(line(`Heartpiercer ${h} + true ${Math.round((3 - h) * 100) / 100}`, duel(withAssassinSkills(base, [0.7, 0.7], [h, Math.round((3 - h) * 100) / 100]), G, A)));
console.log("Why the 0.7 normal part: 54 × 0.7 = 37.8 > Swordsman DEF 35, so the normal part never hits the 1-damage floor vs Swordsman or Bandit.");
const tight = duel(withAssassinSkills(base, [0.65, 0.75], [0.7, 2.3]), S, A);
console.log(`Counter-example: needle 0.65 (54 × 0.65 = 35.1, floor kicks in) → Swordsman vs Assassin ${pct(tight.winA.p)} (base 84.6%) — changed.`);

console.log("\n11) Final A/B for option C — same seed, 10,000 battles");
const cmpC = compareRates(before.winA, cGA.winA);
console.log(line("Before (v1)", before));
console.log(line("After  (option C)", cGA));
console.log(`Change ${(cmpC.diff * 100).toFixed(1)} pts; intervals overlap: ${cmpC.overlap ? "yes (may not be significant)" : "no (difference is likely real)"}; target 55–70%: ${cGA.winA.ci.lo >= 0.55 && cGA.winA.ci.hi <= 0.7 ? "whole interval inside" : "not fully inside"}`);
