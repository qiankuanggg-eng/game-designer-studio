/// <reference lib="webworker" />
import { runJob, type SimJob, type SimJobResult } from "./jobs";

export type WorkerRequest = { type: "start"; jobId: string; job: SimJob } | { type: "cancel"; jobId: string };
export type WorkerResponse =
  | { type: "progress"; jobId: string; completed: number; requested: number }
  | { type: "done"; jobId: string; result: SimJobResult }
  | { type: "error"; jobId: string; message: string };

const cancelled = new Set<string>();
const post = (m: WorkerResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  if (msg.type === "cancel") {
    cancelled.add(msg.jobId);
    return;
  }
  const { jobId, job } = msg;
  try {
    let last = 0;
    const result = await runJob(job, {
      isCancelled: () => cancelled.has(jobId),
      onProgress: (completed, requested) => {
        const now = Date.now();
        if (completed === requested || now - last > 50) {
          last = now;
          post({ type: "progress", jobId, completed, requested });
        }
      },
    });
    post({ type: "done", jobId, result });
  } catch (err) {
    post({ type: "error", jobId, message: err instanceof Error ? err.message : String(err) });
  } finally {
    cancelled.delete(jobId);
  }
};
