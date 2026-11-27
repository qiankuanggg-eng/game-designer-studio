import { runJob, type SimJob, type SimJobResult } from "./jobs";
import type { WorkerRequest, WorkerResponse } from "./sim.worker";

export interface RunningJob {
  result: Promise<SimJobResult>;
  cancel: () => void;
}

let worker: Worker | null = null;
let counter = 0;

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  worker ??= new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module", name: "gds-simulation" });
  return worker;
}

/**
 * Starts a simulation off the main thread. Falls back to chunked main-thread
 * execution where Workers are unavailable (tests).
 */
export function startJob(job: SimJob, onProgress: (completed: number, requested: number) => void): RunningJob {
  const w = getWorker();
  if (!w) {
    let cancelled = false;
    return { result: runJob(job, { onProgress, isCancelled: () => cancelled }), cancel: () => void (cancelled = true) };
  }
  const jobId = `job-${++counter}`;
  const result = new Promise<SimJobResult>((resolve, reject) => {
    const onMessage = (e: MessageEvent<WorkerResponse>) => {
      const m = e.data;
      if (m.jobId !== jobId) return;
      if (m.type === "progress") onProgress(m.completed, m.requested);
      else {
        w.removeEventListener("message", onMessage);
        if (m.type === "done") resolve(m.result);
        else reject(new Error(m.message));
      }
    };
    w.addEventListener("message", onMessage);
    w.postMessage({ type: "start", jobId, job } satisfies WorkerRequest);
  });
  return { result, cancel: () => w.postMessage({ type: "cancel", jobId } satisfies WorkerRequest) };
}
