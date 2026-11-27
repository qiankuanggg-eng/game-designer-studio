import { describe, expect, it } from "vitest";
import { createAutosaver, saveStatusLabel, type SaveStatus } from "../autosave";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function harness(opts: { failTimes?: number; writeMs?: number } = {}) {
  const written: number[] = [];
  const statuses: SaveStatus[] = [];
  let fails = opts.failTimes ?? 0;
  const saver = createAutosaver<number>({
    delayMs: 20,
    save: async (v) => {
      await sleep(opts.writeMs ?? 5);
      if (fails > 0) {
        fails--;
        throw new Error("disk full");
      }
      written.push(v);
    },
    onState: (s) => statuses.push(s.status),
  });
  return { saver, written, statuses };
}

describe("autosave", () => {
  it("debounces rapid edits into a single write of the latest value", async () => {
    const { saver, written, statuses } = harness();
    saver.schedule(1);
    saver.schedule(2);
    saver.schedule(3);
    expect(saver.getState().status).toBe("pending");
    await sleep(60);
    expect(written).toEqual([3]);
    expect(saver.getState().status).toBe("saved");
    expect(statuses.at(-2)).toBe("saving");
    expect(typeof saver.getState().lastSavedAt).toBe("string");
  });

  it("never overlaps writes; an edit during a write is saved afterwards", async () => {
    const { saver, written } = harness({ writeMs: 40 });
    saver.schedule(1);
    await sleep(30); // write of 1 in flight
    expect(saver.getState().status).toBe("saving");
    saver.schedule(2);
    await sleep(150);
    expect(written).toEqual([1, 2]);
    expect(saver.getState().status).toBe("saved");
  });

  it("flush writes immediately without waiting for the debounce", async () => {
    const { saver, written } = harness();
    saver.schedule(7);
    await saver.flush();
    expect(written).toEqual([7]);
    expect(saver.getState().status).toBe("saved");
  });

  it("keeps data on failure, reports the error, and retry persists it", async () => {
    const { saver, written } = harness({ failTimes: 1 });
    saver.schedule(5);
    await saver.flush();
    expect(saver.getState().status).toBe("error");
    expect(saver.getState().error).toBe("disk full");
    expect(saveStatusLabel(saver.getState())).toBe("Save failed");
    expect(written).toEqual([]);
    await saver.retry();
    expect(written).toEqual([5]);
    expect(saver.getState().status).toBe("saved");
    expect(saver.getState().error).toBe(undefined);
  });

  it("a newer edit after a failure supersedes the failed value", async () => {
    const { saver, written } = harness({ failTimes: 1 });
    saver.schedule(1);
    await saver.flush();
    saver.schedule(2);
    await saver.flush();
    expect(written).toEqual([2]);
  });

  it("dispose cancels pending writes", async () => {
    const { saver, written } = harness();
    saver.schedule(1);
    saver.dispose();
    await sleep(50);
    expect(written).toEqual([]);
  });
});
