/**
 * Debounced autosave controller, framework-free.
 *
 * Status model (shown in the top bar, always with text + icon, never color alone):
 *   saved    — everything persisted                       → "Saved"
 *   pending  — changes waiting for the debounce window     → "Saving…"
 *   saving   — write in flight                             → "Saving…"
 *   error    — last write failed; data kept in memory      → "Save failed — Retry"
 *
 * Guarantees:
 *  - Only the latest value is written; rapid edits coalesce.
 *  - Writes never overlap: an edit during a write is saved right after it.
 *  - A failed write keeps the value so `retry()` (or the next edit) can persist it.
 *  - `flush()` writes any pending value immediately (project switch, page hide).
 */

export type SaveStatus = "saved" | "pending" | "saving" | "error";

export interface SaveState {
  status: SaveStatus;
  /** ISO time of the last successful write. */
  lastSavedAt?: string;
  error?: string;
}

export interface Autosaver<T> {
  schedule(value: T): void;
  flush(): Promise<void>;
  retry(): Promise<void>;
  /** Drops any pending (unsaved) value — used when the project is deleted or replaced. */
  cancel(): Promise<void>;
  getState(): SaveState;
  dispose(): void;
}

export interface AutosaverOptions<T> {
  save: (value: T) => Promise<void>;
  delayMs?: number;
  onState?: (state: SaveState) => void;
  now?: () => string;
}

export function createAutosaver<T>({ save, delayMs = 600, onState, now = () => new Date().toISOString() }: AutosaverOptions<T>): Autosaver<T> {
  let state: SaveState = { status: "saved" };
  let latest: { value: T } | undefined; // unsaved value, if any
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | undefined;
  let disposed = false;

  const set = (patch: Partial<SaveState>) => {
    const next: SaveState = { ...state, ...patch };
    if (patch.status && patch.status !== "error") delete next.error;
    state = next;
    onState?.(state);
  };

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  async function run(): Promise<void> {
    clearTimer();
    if (inFlight) {
      await inFlight;
      return latest ? run() : undefined;
    }
    if (!latest) return;
    const { value } = latest;
    latest = undefined;
    set({ status: "saving" });
    inFlight = (async () => {
      try {
        await save(value);
        if (latest) set({ status: "pending" });
        else set({ status: "saved", lastSavedAt: now() });
      } catch (e) {
        // Keep the newest unsaved value: a newer edit wins over the failed one.
        latest ??= { value };
        set({ status: "error", error: e instanceof Error ? e.message : String(e) });
      } finally {
        inFlight = undefined;
      }
    })();
    await inFlight;
    if (latest && state.status === "pending" && !disposed) return run();
  }

  return {
    schedule(value) {
      if (disposed) return;
      latest = { value };
      if (state.status !== "saving") set({ status: "pending" });
      clearTimer();
      timer = setTimeout(() => void run(), delayMs);
    },
    flush: () => run(),
    async retry() {
      if (state.status === "error") await run();
    },
    async cancel() {
      clearTimer();
      latest = undefined;
      // Wait for an in-flight write so the caller's delete/replace lands after it.
      if (inFlight) await inFlight.catch(() => undefined);
      latest = undefined;
      set({ status: "saved" });
    },
    getState: () => state,
    dispose() {
      disposed = true;
      clearTimer();
    },
  };
}

export function saveStatusLabel(s: SaveState): string {
  switch (s.status) {
    case "saved":
      return "Saved";
    case "pending":
    case "saving":
      return "Saving…";
    case "error":
      return "Save failed";
  }
}
