import { createStore, type StoreApi } from "zustand/vanilla";
import { createCharacter, createProject as newProject, createSkill, nowIso } from "@/domain/defaults";
import { cloneProjectWithNewIds, exportFileName, exportProjectJson, parseProjectJson, planImport } from "@/domain/io";
import * as ops from "@/domain/operations";
import { fail, ok, type Result } from "@/domain/result";
import { createSampleProject, SAMPLE_PROJECT_ID } from "@/domain/sample";
import type { Character, CombatRules, Id, Project, Skill } from "@/domain/types";
import { createAutosaver, type Autosaver, type SaveState } from "@/persistence/autosave";
import { summarize, type ActivityEntry, type ActivityKind, type ProjectRepository, type ProjectSummary } from "@/persistence/types";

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
}

export type AppStore = StoreApi<AppState & AppActions>;

export interface AppStoreOptions {
  autosaveDelayMs?: number;
  /** Remembers the last opened project across reloads. */
  lastProject?: { get(): string | null; set(id: string | null): void };
}

const noopLast = { get: () => null, set: () => {} };

export function createAppStore(repo: ProjectRepository, opts: AppStoreOptions = {}): AppStore {
  const last = opts.lastProject ?? noopLast;
  let saver: Autosaver<Project>;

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
    const mutate = <T = void>(fn: (p: Project) => Result<{ project: Project; value: T }>): Result<T> => {
      const cur = get().current;
      if (!cur) return fail("No project is open.");
      const r = fn(cur);
      if (!r.ok) return r;
      set({ current: r.value.project });
      upsertSummary(r.value.project);
      saver.schedule(r.value.project);
      return ok(r.value.value);
    };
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
          if (!doc) return fail("This project no longer exists.");
          set({ current: doc.project, save: { status: "saved" } });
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
        set({ current: null });
        last.set(null);
      },

      async openSample() {
        if (!get().projects.some((p) => p.id === SAMPLE_PROJECT_ID)) {
          const p = createSampleProject();
          await persistNow(p);
          await log("projectCreated", p);
        }
        await get().openProject(SAMPLE_PROJECT_ID);
      },

      async resetSample() {
        const isOpen = get().current?.id === SAMPLE_PROJECT_ID;
        if (isOpen) await saver.cancel();
        const p = createSampleProject();
        await persistNow(p);
        if (isOpen) set({ current: p, save: { status: "saved", lastSavedAt: nowIso() } });
        await log("sampleReset", p);
      },

      async renameProject(id, patch) {
        const name = patch.name.trim();
        if (!name) return fail("Name is required.");
        const meta = { name, ...(patch.description !== undefined ? { description: patch.description } : {}) };
        if (get().current?.id === id) {
          const r = mutate((p) => ok({ project: ops.updateProjectMeta(p, meta), value: undefined }));
          if (!r.ok) return r;
          await saver.flush();
        } else {
          const doc = await repo.getProject(id);
          if (!doc) return fail("This project no longer exists.");
          await persistNow(ops.updateProjectMeta(doc.project, meta));
        }
        await log("projectRenamed", { id, name });
        return ok(undefined);
      },

      async deleteProject(id) {
        const summary = get().projects.find((p) => p.id === id);
        if (get().current?.id === id) {
          await saver.cancel();
          set({ current: null, save: { status: "saved" } });
          last.set(null);
        }
        await repo.deleteProject(id);
        set((s) => ({ projects: s.projects.filter((p) => p.id !== id), corrupted: s.corrupted.filter((c) => c.id !== id) }));
        await log("projectDeleted", { id, name: summary?.name ?? "Unknown project" });
      },

      addCharacter(overrides = {}) {
        const c = createCharacter(overrides);
        return mutate((p) => {
          const r = ops.addCharacter(p, c);
          return r.ok ? ok({ project: r.value, value: c.id }) : r;
        });
      },
      updateCharacter: (id, patch) => mutate((p) => simple(ops.updateCharacter(p, id, patch))),
      duplicateCharacter: (id) =>
        mutate((p) => {
          const r = ops.duplicateCharacter(p, id);
          return r.ok ? ok({ project: r.value.project, value: r.value.newId }) : r;
        }),
      deleteCharacter: (id) => mutate((p) => simple(ops.deleteCharacter(p, id))),

      addSkill(overrides = {}) {
        const s = createSkill(overrides);
        return mutate((p) => {
          const r = ops.addSkill(p, s);
          return r.ok ? ok({ project: r.value, value: s.id }) : r;
        });
      },
      updateSkill: (id, patch) => mutate((p) => simple(ops.updateSkill(p, id, patch))),
      duplicateSkill: (id) =>
        mutate((p) => {
          const r = ops.duplicateSkill(p, id);
          return r.ok ? ok({ project: r.value.project, value: r.value.newId }) : r;
        }),
      deleteSkill: (id, o = {}) => mutate((p) => simple(ops.deleteSkill(p, id, o))),
      assignSkill: (cid, sid) => mutate((p) => simple(ops.assignSkill(p, cid, sid))),
      unassignSkill: (cid, sid) => mutate((p) => simple(ops.unassignSkill(p, cid, sid))),
      moveSkill: (cid, from, to) => mutate((p) => simple(ops.moveSkill(p, cid, from, to))),
      updateRules: (patch) => mutate((p) => ok({ project: ops.updateRules(p, patch), value: undefined })),
      updateProjectMeta: (patch) => mutate((p) => ok({ project: ops.updateProjectMeta(p, patch), value: undefined })),

      checkImport(text) {
        const r = parseProjectJson(text);
        if (!r.ok) return { kind: "invalid", errors: r.errors };
        const plan = planImport(r.value, get().projects);
        return plan.kind === "new"
          ? { kind: "new", project: plan.project }
          : { kind: "conflict", project: plan.incoming, existingName: plan.existing.name, existingUpdatedAt: plan.existing.updatedAt };
      },

      async commitImport(project, mode) {
        const p = mode === "copy" ? cloneProjectWithNewIds(project, " (imported)") : project;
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
    };
  });

  saver = createAutosaver<Project>({
    save: (p) => repo.putProject(p),
    ...(opts.autosaveDelayMs !== undefined ? { delayMs: opts.autosaveDelayMs } : {}),
    onState: (save) => store.setState({ save }),
  });

  return store;
}
