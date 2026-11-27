import { emptyBattles, runDuelChunk, type DuelBattles, type DuelInputs } from "./duel";
import { emptyEncounterBatch, runEncounterChunk, type EncounterBatch, type EncounterInputs } from "./encounter";

/**
 * Simulation jobs, run in chunks so the Worker can report progress and react
 * to cancellation between chunks. Pure TS — usable in a Worker, Node or tests.
 */

export interface DuelJob {
  kind: "duel";
  inputs: DuelInputs;
  masterSeed: number;
  battles: number;
}

export interface EncounterJob {
  kind: "encounter";
  inputs: EncounterInputs;
  masterSeed: number;
  /** Number of full encounter runs. */
  battles: number;
}

export type SimJob = DuelJob | EncounterJob;

export interface DuelJobResult {
  kind: "duel";
  battles: DuelBattles;
  requested: number;
  completed: number;
  /** false when cancelled: partial results must be labelled incomplete. */
  isComplete: boolean;
}

export interface EncounterJobResult {
  kind: "encounter";
  batch: EncounterBatch;
  requested: number;
  completed: number;
  isComplete: boolean;
}

export type SimJobResult = DuelJobResult | EncounterJobResult;

export interface RunOptions {
  onProgress?: (completed: number, requested: number) => void;
  isCancelled?: () => boolean;
  chunkSize?: number;
  /** Yields to the event loop between chunks (lets a Worker receive "cancel"). */
  yieldFn?: () => Promise<void>;
}

const defaultYield = () => new Promise<void>((r) => setTimeout(r, 0));

export function runJob(job: DuelJob, opts?: RunOptions): Promise<DuelJobResult>;
export function runJob(job: EncounterJob, opts?: RunOptions): Promise<EncounterJobResult>;
export function runJob(job: SimJob, opts?: RunOptions): Promise<SimJobResult>;
export async function runJob(job: SimJob, opts: RunOptions = {}): Promise<SimJobResult> {
  // Encounter runs are several battles each, so they use smaller chunks to keep progress smooth.
  const chunk = Math.max(1, opts.chunkSize ?? (job.kind === "duel" ? 250 : 50));
  const yieldFn = opts.yieldFn ?? defaultYield;
  const duel = job.kind === "duel" ? emptyBattles() : null;
  const enc = job.kind === "encounter" ? emptyEncounterBatch(job.inputs.waves.length) : null;
  let done = 0;
  while (done < job.battles) {
    if (opts.isCancelled?.()) break;
    const to = Math.min(job.battles, done + chunk);
    if (job.kind === "duel") runDuelChunk(job.inputs, job.masterSeed, done, to, duel!);
    else runEncounterChunk(job.inputs, job.masterSeed, done, to, enc!);
    done = to;
    opts.onProgress?.(done, job.battles);
    if (done < job.battles) await yieldFn();
  }
  const meta = { requested: job.battles, completed: done, isComplete: done === job.battles };
  return job.kind === "duel" ? { kind: "duel", battles: duel!, ...meta } : { kind: "encounter", batch: enc!, ...meta };
}
