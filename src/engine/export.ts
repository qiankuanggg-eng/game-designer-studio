import { summarizeDuel } from "./analysis";
import { battleSeed } from "./duel";
import type { DuelRun } from "./run";

/** RFC 4180-style CSV cell. */
export function csvCell(v: string | number | boolean): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const row = (cells: (string | number | boolean)[]) => cells.map(csvCell).join(",");

/** One row per battle. `battle_seed` lets any row be replayed independently. */
export function runToCsv(run: DuelRun): string {
  const { aName, bName } = run.config;
  const lines = [row(["battle", "battle_seed", "outcome", "winner", "duration_s", `damage_${aName}`, `damage_${bName}`, "draw_reason"])];
  const b = run.battles;
  for (let i = 0; i < b.outcome.length; i++) {
    const o = b.outcome[i];
    lines.push(
      row([i, battleSeed(run.config.masterSeed, i), o === 0 ? "A" : o === 1 ? "B" : "draw", o === 0 ? aName : o === 1 ? bName : "", (b.durationMs[i]! / 1000).toFixed(3), b.damageA[i]!.toFixed(3), b.damageB[i]!.toFixed(3), b.drawReason[i] ?? ""]),
    );
  }
  return lines.join("\n") + "\n";
}

/** Summary + metadata + per-battle arrays, for reproducing or auditing a run. */
export function runToJson(run: DuelRun): string {
  const s = summarizeDuel(run.battles);
  return JSON.stringify(
    {
      app: "game-designer-studio",
      kind: "simulation-run",
      engineVersion: run.engineVersion,
      createdAt: run.createdAt,
      matchup: { a: run.config.aName, b: run.config.bName },
      source: run.source,
      masterSeed: run.config.masterSeed,
      skillsReadyAtStart: run.config.skillsReadyAtStart,
      requested: run.requested,
      completed: run.completed,
      isComplete: run.isComplete,
      summary: s,
      inputs: run.inputs,
      battles: run.battles,
    },
    null,
    2,
  );
}

export function runFileStem(run: DuelRun): string {
  const slug = `${run.config.aName}-vs-${run.config.bName}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug}-seed${run.config.masterSeed}${run.isComplete ? "" : "-incomplete"}`;
}
