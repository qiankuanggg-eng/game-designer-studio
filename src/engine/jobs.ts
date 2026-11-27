import { emptyBattles, runDuelChunk, type DuelBattles, type DuelInputs } from "./duel";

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

export type SimJob = DuelJob;

export interface DuelJobResult {
  kind: "duel";
  battles: DuelBattles;
  requested: number;
  completed: number;
  /** false when cancelled: partial results must be labelled incomplete. */
  isComplete: boolean;
}

export type SimJobResult = DuelJobResult;

export interface RunOptions {
  onProgress?: (completed: number, requested: number) => void;
  isCancelled?: () => boolean;
  chunkSize?: number;
  /** Yields to the event loop between chunks (lets a Worker receive "cancel"). */
  yieldFn?: () => Promise<void>;
}

const defaultYield = () => new Promise<void>((r) => setTimeout(r, 0));

export async function runJob(job: SimJob, opts: RunOptions = {}): Promise<SimJobResult> {
  const chunk = Math.max(1, opts.chunkSize ?? 250);
  const yieldFn = opts.yieldFn ?? defaultYield;
  const battles = emptyBattles();
  let done = 0;
  while (done < job.battles) {
    if (opts.isCancelled?.()) break;
    const to = Math.min(job.battles, done + chunk);
    runDuelChunk(job.inputs, job.masterSeed, done, to, battles);
    done = to;
    opts.onProgress?.(done, job.battles);
    if (done < job.battles) await yieldFn();
  }
  return { kind: "duel", battles, requested: job.battles, completed: done, isComplete: done === job.battles };
}
