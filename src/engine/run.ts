import type { Id } from "@/domain/types";
import type { DuelBattles, DuelInputs } from "./duel";
import type { EncounterBatch, EncounterInputs } from "./encounter";

/**
 * A stored simulation run. `inputs` is a frozen copy of the resolved
 * combatants and rules at run time, so results and replays stay exact even
 * after the project is edited.
 */
export interface DuelRun {
  id: Id;
  projectId: Id;
  kind: "duel";
  createdAt: string;
  engineVersion: string;
  config: {
    aId: Id;
    bId: Id;
    aName: string;
    bName: string;
    battles: number;
    masterSeed: number;
    skillsReadyAtStart: boolean;
  };
  /** Which data the run used: the live project or an immutable version snapshot. */
  source: { type: "current" } | { type: "snapshot"; snapshotId: Id; label: string };
  inputs: DuelInputs;
  requested: number;
  completed: number;
  /** false = cancelled; results cover only `completed` battles and are labelled incomplete everywhere. */
  isComplete: boolean;
  battles: DuelBattles;
}

/** A stored encounter batch (schema-free record, see DuelRun for the conventions). */
export interface EncounterRun {
  id: Id;
  projectId: Id;
  kind: "encounter";
  createdAt: string;
  engineVersion: string;
  config: { encounterId: Id; encounterName: string; heroName: string; runs: number; masterSeed: number; skillsReadyAtStart: boolean };
  inputs: EncounterInputs;
  requested: number;
  completed: number;
  isComplete: boolean;
  batch: EncounterBatch;
}

export type SimulationRun = DuelRun | EncounterRun;

export const isDuelRun = (r: SimulationRun): r is DuelRun => r.kind === "duel";
export const isEncounterRun = (r: SimulationRun): r is EncounterRun => r.kind === "encounter";

export interface RunSummaryRow {
  id: Id;
  createdAt: string;
  label: string;
  isComplete: boolean;
}

export function runLabel(r: Pick<DuelRun, "config" | "source">): string {
  const src = r.source.type === "snapshot" ? ` · ${r.source.label}` : "";
  return `${r.config.aName} vs ${r.config.bName}${src}`;
}
