/**
 * Prints a round-robin win-rate matrix for the sample project using the real engine.
 * Usage: npx tsx scripts/matrix.ts [battles] [masterSeed]
 */
import { createSampleProject } from "../src/domain/sample";
import { runDuelBatch } from "../src/engine/duel";
import { resolveCombatant } from "../src/engine/resolve";

const battles = Number(process.argv[2] ?? 10000);
const seed = Number(process.argv[3] ?? 20261127);
const base = createSampleProject();
for (const formula of ["subtractive", "ratio"] as const) {
  const p = { ...base, rules: { ...base.rules, damageFormula: formula } };
  const roster = p.characters.filter((c) => c.class !== "Enemy"); // duel archetypes only
  const ids = roster.map((c) => c.id);
  const names = roster.map((c) => c.name);
  console.log(`\n${formula} — row win % vs column (draw %), ${battles} battles, seed ${seed}`);
  console.log("".padEnd(11) + names.map((n) => n.padStart(16)).join(""));
  for (let i = 0; i < ids.length; i++) {
    let row = names[i]!.padEnd(11);
    for (let j = 0; j < ids.length; j++) {
      if (i === j) { row += "—".padStart(16); continue; }
      const a = resolveCombatant(p, ids[i]!), b = resolveCombatant(p, ids[j]!);
      if (!a.ok || !b.ok) throw new Error("resolve");
      const r = runDuelBatch({ a: a.value, b: b.value, rules: p.rules, skillsReadyAtStart: true }, seed, battles);
      const w = r.outcome.filter((o) => o === 0).length / battles, d = r.outcome.filter((o) => o === 2).length / battles;
      row += `${(w * 100).toFixed(1)}% (${(d * 100).toFixed(1)})`.padStart(16);
    }
    console.log(row);
  }
}
