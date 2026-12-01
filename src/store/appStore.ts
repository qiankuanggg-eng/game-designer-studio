import { createStore, type StoreApi } from "zustand/vanilla";
import { createCharacter, createEncounter, createItem, createProject as newProject, createSkill, nowIso } from "@/domain/defaults";
import { cloneProjectWithNewIds, exportFileName, exportProjectJson, parseProjectJson, planImport } from "@/domain/io";
import * as ops from "@/domain/operations";
import { fail, ok, type Result } from "@/domain/result";
import { createSampleProject, SAMPLE_PROJECT_ID } from "@/domain/sample";
import type { BalanceTargets, Character, CombatRules, Encounter, Id, Item, Project, Range, Skill, VersionSnapshot } from "@/domain/types";
import { createSnapshot as buildSnapshot } from "@/domain/versions";
import { createAutosaver, type Autosaver, type SaveState } from "@/persistence/autosave";
import { startJob as defaultStartJob, type RunningJob } from "@/engine/client";
import type { SimJob } from "@/engine/jobs";
import { checkRules, resolveCombatant, resolveEncounter } from "@/engine/resolve";
import type { DuelRun, EncounterRun, SimulationRun } from "@/engine/run";
import { ENGINE_VERSION } from "@/engine/types";
import { summarize, type ActivityEntry, type ActivityKind, type ProjectRepository, type ProjectSummary } from "@/persistence/types";
import { currentLang, t } from "@/i18n";

/**
 * Application store. A thin layer over pure domain operations:
 *   domain/operations → new Project  →  set state  →  debounced autosave → repository
 * Created with `createAppStore(repo)` so tests can inject an in-memory or
 * fake-IndexedDB repository. React binds to it via `store/context.tsx`.
 */

export type LoadStatus = "loading" | "ready" | "error";

export type ImportCheck =
  | { kind: "invalid"; errors: string[] }
  | { kind: "new"; project: Project }
  | { kind: "conflict"; project: Project; existingName: string; existingUpdatedAt: string };

export type ImportMode = "new" | "replace" | "copy";

export interface AppState {
  status: LoadStatus;
  loadError?: string;
  projects: ProjectSummary[];
  /** Stored records that failed to parse — shown in the Workspace, never silently dropped. */
  corrupted: { id: string; errors: string[] }[];
  activity: ActivityEntry[];
  current: Project | null;
  /** True while a project is being opened. */
  opening: boolean;
  save: SaveState;
  /** Saved simulation runs of the open project, newest first. */
  runs: SimulationRun[];
  /** Immutable version snapshots of the open project, newest first. */
  snapshots: VersionSnapshot[];
  /** Undo/redo history for the open project (newest last). */
  history: { past: HistoryEntry[]; future: HistoryEntry[] };
  /** The simulation currently running, if any (one at a time). */
  activeJob: { label: string; completed: number; requested: number; cancelling: boolean } | null;
}

export interface HistoryEntry {
  project: Project;
  /** What the step did, e.g. "Delete character “Bandit”" (shown on the Undo/Redo buttons). */
  label: string;
  /** Edits with the same key within COALESCE_MS merge into one step (typing in a field). */
  key?: string;
  at: number;
}

export const HISTORY_LIMIT = 100;
export const COALESCE_MS = 1000;

export interface DuelRequest {
  aId: Id;
  bId: Id;
  battles: number;
  masterSeed: number;
  skillsReadyAtStart: boolean;
  /** Use an immutable version instead of the live project (M3). */
  source?: { snapshotId: Id; label: string; project: Project };
}

export interface AppActions {
  init(): Promise<void>;
  createProject(name: string, description?: string): Promise<Id>;
  openProject(id: Id): Promise<Result<Project>>;
  closeProject(): Promise<void>;
  openSample(): Promise<void>;
  resetSample(): Promise<void>;
  renameProject(id: Id, patch: { name: string; description?: string }): Promise<Result<void>>;
  deleteProject(id: Id): Promise<void>;

  addCharacter(overrides?: Partial<Omit<Character, "id">>): Result<Id>;
  updateCharacter(id: Id, patch: Partial<Omit<Character, "id">>): Result<void>;
  duplicateCharacter(id: Id): Result<Id>;
  deleteCharacter(id: Id): Result<void>;
  addSkill(overrides?: Partial<Omit<Skill, "id">>): Result<Id>;
  updateSkill(id: Id, patch: Partial<Omit<Skill, "id">>): Result<void>;
  duplicateSkill(id: Id): Result<Id>;
  deleteSkill(id: Id, opts?: { removeReferences?: boolean }): Result<void>;
  assignSkill(characterId: Id, skillId: Id): Result<void>;
  unassignSkill(characterId: Id, skillId: Id): Result<void>;
  moveSkill(characterId: Id, from: number, to: number): Result<void>;
  updateRules(patch: Partial<CombatRules>): Result<void>;
  /** Inline edit of the open project's name/description (no activity entry per keystroke). */
  updateProjectMeta(patch: Partial<Pick<Project, "name" | "description">>): Result<void>;

  checkImport(text: string): ImportCheck;
  commitImport(project: Project, mode: ImportMode): Promise<Id>;
  exportCurrent(): { fileName: string; text: string } | null;

  flushSave(): Promise<void>;
  retrySave(): Promise<void>;

  /** Undo / redo project edits. Returns the label of the step undone/redone, or null if none. */
  undo(): string | null;
  redo(): string | null;

  /** Validates and starts a 1v1 batch. Resolves with the stored run (complete or flagged incomplete). */
  startDuel(req: DuelRequest): Result<Promise<DuelRun>>;
  cancelJob(): void;
  deleteRun(id: Id): Promise<void>;

  updateBalance(patch: Partial<Omit<BalanceTargets, "matchups">>): Result<void>;
  setMatchupTarget(aId: Id, bId: Id, winRate: Range | null, note?: string): Result<void>;
  createSnapshot(label: string, note?: string): Promise<Result<VersionSnapshot>>;
  deleteSnapshot(id: Id): Promise<void>;

  addItem(overrides?: Partial<Omit<Item, "id">>): Result<Id>;
  updateItem(id: Id, patch: Partial<Omit<Item, "id">>): Result<void>;
  duplicateItem(id: Id): Result<Id>;
  deleteItem(id: Id, opts?: { removeReferences?: boolean }): Result<void>;
  equipItem(characterId: Id, itemId: Id): Result<void>;
  unequipItem(characterId: Id, itemId: Id): Result<void>;

  addEncounter(overrides?: Partial<Omit<Encounter, "id">>): Result<Id>;
  updateEncounter(id: Id, patch: Partial<Omit<Encounter, "id">>): Result<void>;
  duplicateEncounter(id: Id): Result<Id>;
  deleteEncounter(id: Id): Result<void>;
  /** Validates and starts a batch of full encounter runs. */
  startEncounter(req: { encounterId: Id; runs: number; masterSeed: number; skillsReadyAtStart: boolean }): Result<Promise<EncounterRun>>;
}

export type AppStore = StoreApi<AppState & AppActions>;

export interface AppStoreOptions {
  autosaveDelayMs?: number;
  /** Remembers the last opened project across reloads. */
  lastProject?: { get(): string | null; set(id: string | null): void };
  /** Injected for tests; defaults to the Web Worker client. */
  startJob?: (job: SimJob, onProgress: (completed: number, requested: number) => void) => RunningJob;
}

const noopLast = { get: () => null, set: () => {} };

export function createAppStore(repo: ProjectRepository, opts: AppStoreOptions = {}): AppStore {
  const last = opts.lastProject ?? noopLast;
  let saver: Autosaver<Project>;
  const startJob = opts.startJob ?? defaultStartJob;
  let running: RunningJob | null = null;

  const store = createStore<AppState & AppActions>()((set, get) => {
    const upsertSummary = (p: Project) =>
      set((s) => {
        const summary = summarize(p);
        const rest = s.projects.filter((x) => x.id !== p.id);
        return { projects: [summary, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
      });

    const log = async (kind: ActivityKind, p: Pick<Project, "id" | "name">) => {
      const entry: ActivityEntry = { at: nowIso(), kind, projectId: p.id, projectName: p.name };
      set((s) => ({ activity: [entry, ...s.activity].slice(0, 50) }));
      try {
        await repo.addActivity(entry);
      } catch {
        /* Activity is best-effort; never block the user on it. */
      }
    };

    /** Applies a pure operation to the open project, then schedules autosave. */
    const mutate = <T = void>(fn: (p: Project) => Result<{ project: Project; value: T }>, meta: { label: string; key?: string }): Result<T> => {
      const cur = get().current;
      if (!cur) return fail(t("No project is open."));
      const r = fn(cur);
      if (!r.ok) return r;
      const now = Date.now();
      const { past } = get().history;
      const top = past.at(-1);
      // Coalesce rapid edits to the same field into one undo step; keep the oldest "before" state.
      const merge = meta.key !== undefined && top?.key === meta.key && now - top.at < COALESCE_MS;
      const nextPast = merge ? [...past.slice(0, -1), { ...top, at: now }] : [...past, { project: cur, label: meta.label, ...(meta.key !== undefined ? { key: meta.key } : {}), at: now }];
      set({ current: r.value.project, history: { past: nextPast.slice(-HISTORY_LIMIT), future: [] } });
      upsertSummary(r.value.project);
      saver.schedule(r.value.project);
      return ok(r.value.value);
    };
    const clearHistory = () => set({ history: { past: [], future: [] } });
    const nm = (kind: "characters" | "skills" | "items" | "encounters", id: Id) => {
      const list = (get().current?.[kind] ?? []) as { id: Id; name: string }[];
      return `“${list.find((x) => x.id === id)?.name || t("Unnamed")}”`;
    };
    const fields = (patch: object) => Object.keys(patch).sort().join(",");
    const simple = (r: Result<Project>): Result<{ project: Project; value: void }> =>
      r.ok ? ok({ project: r.value, value: undefined }) : r;

    const persistNow = async (p: Project) => {
      await repo.putProject(p);
      upsertSummary(p);
    };

    let initPromise: Promise<void> | null = null;
    const doInit = async () => {
      set({ status: "loading" });
        try {
          await refreshList();
          set({ activity: await repo.listActivity(), status: "ready" });
          const lastId = last.get();
          if (lastId && get().projects.some((p) => p.id === lastId)) await get().openProject(lastId);
        } catch (e) {
          set({ status: "error", loadError: e instanceof Error ? e.message : String(e) });
        }
    };

    const refreshList = async () => {
      const { projects, failed } = await repo.listProjects();
      set({ projects, corrupted: failed });
    };

    return {
      status: "loading",
      projects: [],
      corrupted: [],
      activity: [],
      current: null,
      opening: false,
      save: { status: "saved" },
      runs: [],
      snapshots: [],
      history: { past: [], future: [] },
      activeJob: null,

      init() {
        // Idempotent while in flight (React StrictMode mounts effects twice in dev).
        if (initPromise) return initPromise;
        initPromise = doInit().finally(() => {
          initPromise = null;
        });
        return initPromise;
      },
      async createProject(name, description) {
        const p = newProject({ name, ...(description !== undefined ? { description } : {}) });
        await persistNow(p);
        await log("projectCreated", p);
        await get().openProject(p.id);
        return p.id;
      },

      async openProject(id) {
        await saver.flush();
        set({ opening: true });
        try {
          const doc = await repo.getProject(id);
          if (!doc) return fail(t("This project no longer exists."));
          const [runs, snapshots] = await Promise.all([repo.listRuns(id), repo.listSnapshots(id)]);
          set({ current: doc.project, save: { status: "saved" }, runs, snapshots, history: { past: [], future: [] } });
          last.set(id);
          await log("projectOpened", doc.project);
          return ok(doc.project);
        } catch (e) {
          return fail(e instanceof Error ? e.message : String(e));
        } finally {
          set({ opening: false });
        }
      },

      async closeProject() {
        await saver.flush();
        set({ current: null, runs: [], snapshots: [] });
        clearHistory();
        last.set(null);
      },

      async openSample() {
        if (!get().projects.some((p) => p.id === SAMPLE_PROJECT_ID)) {
          const p = createSampleProject(currentLang());
          await persistNow(p);
          await log("projectCreated", p);
        }
        await get().openProject(SAMPLE_PROJECT_ID);
      },

      async resetSample() {
        const isOpen = get().current?.id === SAMPLE_PROJECT_ID;
        if (isOpen) await saver.cancel();
        const p = createSampleProject(currentLang());
        await persistNow(p);
        if (isOpen) {
          set({ current: p, save: { status: "saved", lastSavedAt: nowIso() } });
          clearHistory();
        }
        await log("sampleReset", p);
      },

      async renameProject(id, patch) {
        const name = patch.name.trim();
        if (!name) return fail(t("Name is required."));
        const meta = { name, ...(patch.description !== undefined ? { description: patch.description } : {}) };
        if (get().current?.id === id) {
          const r = mutate((p) => ok({ project: ops.updateProjectMeta(p, meta), value: undefined }), { label: t("Rename project") });
          if (!r.ok) return r;
          await saver.flush();
        } else {
          const doc = await repo.getProject(id);
          if (!doc) return fail(t("This project no longer exists."));
          await persistNow(ops.updateProjectMeta(doc.project, meta));
        }
        await log("projectRenamed", { id, name });
        return ok(undefined);
      },

      async deleteProject(id) {
        const summary = get().projects.find((p) => p.id === id);
        if (get().current?.id === id) {
          await saver.cancel();
          set({ current: null, save: { status: "saved" }, runs: [], snapshots: [] });
          clearHistory();
          last.set(null);
        }
        await repo.deleteProject(id);
        set((s) => ({ projects: s.projects.filter((p) => p.id !== id), corrupted: s.corrupted.filter((c) => c.id !== id) }));
        await log("projectDeleted", { id, name: summary?.name ?? t("Unknown project") });
      },

      addCharacter(overrides = {}) {
        const c = createCharacter(overrides);
        return mutate(
          (p) => {
            const r = ops.addCharacter(p, c);
            return r.ok ? ok({ project: r.value, value: c.id }) : r;
          },
          { label: t("Add character “{name}”", { name: c.name }) },
        );
      },
      updateCharacter: (id, patch) => mutate((p) => simple(ops.updateCharacter(p, id, patch)), { label: t("Edit {id} ({patch})", { id: nm("characters", id), patch: fields(patch) }), key: `char:${id}:${fields(patch)}` }),
      duplicateCharacter: (id) =>
        mutate(
          (p) => {
            const r = ops.duplicateCharacter(p, id);
            return r.ok ? ok({ project: r.value.project, value: r.value.newId }) : r;
          },
          { label: t("Duplicate character {id}", { id: nm("characters", id) }) },
        ),
      deleteCharacter: (id) => mutate((p) => simple(ops.deleteCharacter(p, id)), { label: t("Delete character {id}", { id: nm("characters", id) }) }),

      addSkill(overrides = {}) {
        const s = createSkill(overrides);
        return mutate(
          (p) => {
            const r = ops.addSkill(p, s);
            return r.ok ? ok({ project: r.value, value: s.id }) : r;
          },
          { label: t("Add skill “{name}”", { name: s.name }) },
        );
      },
      updateSkill: (id, patch) => mutate((p) => simple(ops.updateSkill(p, id, patch)), { label: t("Edit skill {id} ({patch})", { id: nm("skills", id), patch: fields(patch) }), key: `skill:${id}:${fields(patch)}` }),
      duplicateSkill: (id) =>
        mutate(
          (p) => {
            const r = ops.duplicateSkill(p, id);
            return r.ok ? ok({ project: r.value.project, value: r.value.newId }) : r;
          },
          { label: t("Duplicate skill {id}", { id: nm("skills", id) }) },
        ),
      deleteSkill: (id, o = {}) => mutate((p) => simple(ops.deleteSkill(p, id, o)), { label: t("Delete skill {id}", { id: nm("skills", id) }) }),
      assignSkill: (cid, sid) => mutate((p) => simple(ops.assignSkill(p, cid, sid)), { label: t("Give {sid} to {cid}", { sid: nm("skills", sid), cid: nm("characters", cid) }) }),
      unassignSkill: (cid, sid) => mutate((p) => simple(ops.unassignSkill(p, cid, sid)), { label: t("Remove {sid} from {cid}", { sid: nm("skills", sid), cid: nm("characters", cid) }) }),
      moveSkill: (cid, from, to) => mutate((p) => simple(ops.moveSkill(p, cid, from, to)), { label: t("Reorder skills of {cid}", { cid: nm("characters", cid) }) }),
      updateRules: (patch) => mutate((p) => ok({ project: ops.updateRules(p, patch), value: undefined }), { label: t("Edit rules ({patch})", { patch: fields(patch) }), key: `rules:${fields(patch)}` }),
      updateProjectMeta: (patch) => mutate((p) => ok({ project: ops.updateProjectMeta(p, patch), value: undefined }), { label: t("Edit project {patch}", { patch: fields(patch) }), key: `meta:${fields(patch)}` }),

      checkImport(text) {
        const r = parseProjectJson(text);
        if (!r.ok) return { kind: "invalid", errors: r.errors };
        const plan = planImport(r.value, get().projects);
        return plan.kind === "new"
          ? { kind: "new", project: plan.project }
          : { kind: "conflict", project: plan.incoming, existingName: plan.existing.name, existingUpdatedAt: plan.existing.updatedAt };
      },

      async commitImport(project, mode) {
        const p = mode === "copy" ? cloneProjectWithNewIds(project, t(" (imported)")) : project;
        if (mode === "replace" && get().current?.id === p.id) await saver.cancel();
        await persistNow(p);
        await log("projectImported", p);
        await get().openProject(p.id);
        return p.id;
      },

      exportCurrent() {
        const p = get().current;
        if (!p) return null;
        void log("projectExported", p);
        return { fileName: exportFileName(p), text: exportProjectJson(p) };
      },

      flushSave: () => saver.flush(),
      retrySave: () => saver.retry(),

      undo() {
        const cur = get().current;
        const { past, future } = get().history;
        const step = past.at(-1);
        if (!cur || !step) return null;
        const restored = { ...step.project, updatedAt: nowIso() };
        set({ current: restored, history: { past: past.slice(0, -1), future: [...future, { project: cur, label: step.label, at: Date.now() }] } });
        upsertSummary(restored);
        saver.schedule(restored);
        return step.label;
      },

      redo() {
        const cur = get().current;
        const { past, future } = get().history;
        const step = future.at(-1);
        if (!cur || !step) return null;
        const restored = { ...step.project, updatedAt: nowIso() };
        set({ current: restored, history: { past: [...past, { project: cur, label: step.label, at: Date.now() }], future: future.slice(0, -1) } });
        upsertSummary(restored);
        saver.schedule(restored);
        return step.label;
      },

      startDuel(req) {
        const live = get().current;
        if (!live) return fail(t("No project is open."));
        if (get().activeJob) return fail(t("A simulation is already running."));
        if (req.aId === req.bId) return fail(t("Pick two different characters."));
        if (!Number.isInteger(req.battles) || req.battles < 1) return fail(t("Battle count must be a positive whole number."));
        const project = req.source?.project ?? live;
        const rulesOk = checkRules(project);
        const a = resolveCombatant(project, req.aId);
        const b = resolveCombatant(project, req.bId);
        const errors = [...(rulesOk.ok ? [] : rulesOk.errors), ...(a.ok ? [] : a.errors), ...(b.ok ? [] : b.errors)];
        if (errors.length || !a.ok || !b.ok) return fail(...errors);

        const inputs = { a: a.value, b: b.value, rules: { ...project.rules }, skillsReadyAtStart: req.skillsReadyAtStart };
        const label = `${a.value.name} vs ${b.value.name}`;
        set({ activeJob: { label, completed: 0, requested: req.battles, cancelling: false } });
        running = startJob({ kind: "duel", inputs, masterSeed: req.masterSeed, battles: req.battles }, (completed, requested) =>
          set((s) => (s.activeJob ? { activeJob: { ...s.activeJob, completed, requested } } : {})),
        );
        const projectId = live.id;
        return ok(
          running.result
            .then(async (res) => {
              if (res.kind !== "duel") throw new Error(t("Unexpected job result."));
              const run: DuelRun = {
                id: crypto.randomUUID(),
                projectId,
                kind: "duel",
                createdAt: nowIso(),
                engineVersion: ENGINE_VERSION,
                config: { aId: req.aId, bId: req.bId, aName: a.value.name, bName: b.value.name, battles: req.battles, masterSeed: req.masterSeed, skillsReadyAtStart: req.skillsReadyAtStart },
                source: req.source ? { type: "snapshot", snapshotId: req.source.snapshotId, label: req.source.label } : { type: "current" },
                inputs,
                requested: res.requested,
                completed: res.completed,
                isComplete: res.isComplete,
                battles: res.battles,
              };
              await repo.putRun(run);
              if (get().current?.id === projectId) set((s) => ({ runs: [run, ...s.runs] }));
              return run;
            })
            .finally(() => {
              running = null;
              set({ activeJob: null });
            }),
        );
      },

      cancelJob() {
        if (!running) return;
        running.cancel();
        set((s) => (s.activeJob ? { activeJob: { ...s.activeJob, cancelling: true } } : {}));
      },

      async deleteRun(id) {
        await repo.deleteRun(id);
        set((s) => ({ runs: s.runs.filter((r) => r.id !== id) }));
      },

      updateBalance: (patch) => mutate((p) => ok({ project: ops.updateBalance(p, patch), value: undefined }), { label: t("Edit balance targets ({patch})", { patch: fields(patch) }), key: `balance:${fields(patch)}` }),
      setMatchupTarget: (aId, bId, winRate, note) =>
        mutate((p) => simple(ops.setMatchupTarget(p, aId, bId, winRate, note)), { label: t(winRate ? "Set target {a} vs {b}" : "Clear target {a} vs {b}", { a: nm("characters", aId), b: nm("characters", bId) }) }),

      async createSnapshot(label, note) {
        const p = get().current;
        if (!p) return fail(t("No project is open."));
        const snap = buildSnapshot(p, label, ENGINE_VERSION, note);
        await repo.addSnapshot(snap);
        set((s) => ({ snapshots: [snap, ...s.snapshots] }));
        await log("snapshotCreated", { id: p.id, name: `${p.name} — ${snap.label}` });
        return ok(snap);
      },

      async deleteSnapshot(id) {
        await repo.deleteSnapshot(id);
        set((s) => ({ snapshots: s.snapshots.filter((x) => x.id !== id) }));
      },

      addItem(overrides = {}) {
        const it = createItem(overrides);
        return mutate(
          (p) => {
            const r = ops.addItem(p, it);
            return r.ok ? ok({ project: r.value, value: it.id }) : r;
          },
          { label: t("Add item “{name}”", { name: it.name }) },
        );
      },
      updateItem: (id, patch) => mutate((p) => simple(ops.updateItem(p, id, patch)), { label: t("Edit item {id} ({patch})", { id: nm("items", id), patch: fields(patch) }), key: `item:${id}:${fields(patch)}` }),
      duplicateItem: (id) =>
        mutate(
          (p) => {
            const r = ops.duplicateItem(p, id);
            return r.ok ? ok({ project: r.value.project, value: r.value.newId }) : r;
          },
          { label: t("Duplicate item {id}", { id: nm("items", id) }) },
        ),
      deleteItem: (id, o = {}) => mutate((p) => simple(ops.deleteItem(p, id, o)), { label: t("Delete item {id}", { id: nm("items", id) }) }),
      equipItem: (cid, iid) => mutate((p) => simple(ops.equipItem(p, cid, iid)), { label: t("Equip {iid} on {cid}", { iid: nm("items", iid), cid: nm("characters", cid) }) }),
      unequipItem: (cid, iid) => mutate((p) => simple(ops.unequipItem(p, cid, iid)), { label: t("Unequip {iid} from {cid}", { iid: nm("items", iid), cid: nm("characters", cid) }) }),

      addEncounter(overrides = {}) {
        const e = createEncounter(overrides);
        return mutate(
          (p) => {
            const r = ops.addEncounter(p, e);
            return r.ok ? ok({ project: r.value, value: e.id }) : r;
          },
          { label: t("Add encounter “{name}”", { name: e.name }) },
        );
      },
      updateEncounter: (id, patch) =>
        mutate((p) => simple(ops.updateEncounter(p, id, patch)), { label: t("Edit encounter {id} ({patch})", { id: nm("encounters", id), patch: fields(patch) }), key: `enc:${id}:${fields(patch)}` }),
      duplicateEncounter: (id) =>
        mutate(
          (p) => {
            const r = ops.duplicateEncounter(p, id);
            return r.ok ? ok({ project: r.value.project, value: r.value.newId }) : r;
          },
          { label: t("Duplicate encounter {id}", { id: nm("encounters", id) }) },
        ),
      deleteEncounter: (id) => mutate((p) => simple(ops.deleteEncounter(p, id)), { label: t("Delete encounter {id}", { id: nm("encounters", id) }) }),

      startEncounter(req) {
        const project = get().current;
        if (!project) return fail(t("No project is open."));
        if (get().activeJob) return fail(t("A simulation is already running."));
        if (!Number.isInteger(req.runs) || req.runs < 1) return fail(t("Run count must be a positive whole number."));
        const resolved = resolveEncounter(project, req.encounterId, req.skillsReadyAtStart);
        if (!resolved.ok) return resolved;
        const enc = project.encounters.find((e) => e.id === req.encounterId)!;
        const inputs = resolved.value;
        set({ activeJob: { label: enc.name, completed: 0, requested: req.runs, cancelling: false } });
        running = startJob({ kind: "encounter", inputs, masterSeed: req.masterSeed, battles: req.runs }, (completed, requested) =>
          set((s) => (s.activeJob ? { activeJob: { ...s.activeJob, completed, requested } } : {})),
        );
        const projectId = project.id;
        return ok(
          running.result
            .then(async (res) => {
              if (res.kind !== "encounter") throw new Error(t("Unexpected job result."));
              const run: EncounterRun = {
                id: crypto.randomUUID(),
                projectId,
                kind: "encounter",
                createdAt: nowIso(),
                engineVersion: ENGINE_VERSION,
                config: { encounterId: enc.id, encounterName: enc.name, heroName: inputs.hero.name, runs: req.runs, masterSeed: req.masterSeed, skillsReadyAtStart: req.skillsReadyAtStart },
                inputs,
                requested: res.requested,
                completed: res.completed,
                isComplete: res.isComplete,
                batch: res.batch,
              };
              await repo.putRun(run);
              if (get().current?.id === projectId) set((s) => ({ runs: [run, ...s.runs] }));
              return run;
            })
            .finally(() => {
              running = null;
              set({ activeJob: null });
            }),
        );
      },
    };
  });

  saver = createAutosaver<Project>({
    save: (p) => repo.putProject(p),
    ...(opts.autosaveDelayMs !== undefined ? { delayMs: opts.autosaveDelayMs } : {}),
    onState: (save) => store.setState({ save }),
  });

  return store;
}
