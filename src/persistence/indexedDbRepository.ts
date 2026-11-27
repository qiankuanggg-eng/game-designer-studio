import { CURRENT_SCHEMA_VERSION } from "../domain/migrations";
import { parseProjectDocument } from "../domain/schema";
import type { Id, Project, ProjectDocument, VersionSnapshot } from "../domain/types";
import type { SimulationRun } from "../engine/run";
import { ACTIVITY_LIMIT, summarize, type ActivityEntry, type ProjectRepository, type ProjectSummary } from "./types";

/**
 * IndexedDB repository using the native browser API (no wrapper library yet —
 * see ROADMAP D-13). Database layout (DB version 1):
 *   projects  keyPath "project.id"  → ProjectDocument (versioned envelope)
 *   activity  autoIncrement, index "at" → ActivityEntry
 *
 * DB_VERSION is the IndexedDB store layout version; it is independent of the
 * document `schemaVersion`, which is migrated on read by parseProjectDocument.
 */

export const DB_NAME = "game-designer-studio";
export const DB_VERSION = 2;
const PROJECTS = "projects";
const ACTIVITY = "activity";
const RUNS = "runs";
const SNAPSHOTS = "snapshots";

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function openDatabase(factory: IDBFactory = globalThis.indexedDB): Promise<IDBDatabase> {
  if (!factory) return Promise.reject(new Error("IndexedDB is not available in this browser (private mode may disable it)."));
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: "project.id" });
      if (!db.objectStoreNames.contains(ACTIVITY)) {
        const store = db.createObjectStore(ACTIVITY, { autoIncrement: true });
        store.createIndex("at", "at");
      }
      for (const name of [RUNS, SNAPSHOTS]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" }).createIndex("projectId", "projectId");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the database."));
    req.onblocked = () => reject(new Error("Database upgrade blocked — close other tabs of Game Designer Studio and reload."));
  });
}

export async function createIndexedDbRepository(factory?: IDBFactory): Promise<ProjectRepository> {
  const db = await openDatabase(factory);

  return {
    async listProjects() {
      const tx = db.transaction(PROJECTS, "readonly");
      const [keys, values] = await Promise.all([
        promisify(tx.objectStore(PROJECTS).getAllKeys()),
        promisify(tx.objectStore(PROJECTS).getAll()),
      ]);
      const projects: ProjectSummary[] = [];
      const failed: { id: string; errors: string[] }[] = [];
      values.forEach((raw: unknown, i) => {
        const r = parseProjectDocument(raw);
        if (r.ok) projects.push(summarize(r.value.project));
        else failed.push({ id: String(keys[i]), errors: r.errors });
      });
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { projects, failed };
    },

    async getProject(id: Id): Promise<ProjectDocument | undefined> {
      const raw: unknown = await promisify(db.transaction(PROJECTS, "readonly").objectStore(PROJECTS).get(id));
      if (raw === undefined) return undefined;
      const r = parseProjectDocument(raw);
      if (!r.ok) throw new Error(`Project ${id} is corrupted: ${r.errors.join("; ")}`);
      return r.value;
    },

    async putProject(project: Project) {
      const tx = db.transaction(PROJECTS, "readwrite");
      const doc: ProjectDocument = { schemaVersion: CURRENT_SCHEMA_VERSION, app: "game-designer-studio", project };
      // structuredClone guards against storing proxies/frozen store objects by reference.
      tx.objectStore(PROJECTS).put(structuredClone(doc));
      await txDone(tx);
    },

    async deleteProject(id: Id) {
      const tx = db.transaction([PROJECTS, RUNS, SNAPSHOTS], "readwrite");
      tx.objectStore(PROJECTS).delete(id);
      for (const name of [RUNS, SNAPSHOTS]) {
        const req = tx.objectStore(name).index("projectId").openKeyCursor(id);
        req.onsuccess = () => {
          const c = req.result;
          if (c) {
            tx.objectStore(name).delete(c.primaryKey);
            c.continue();
          }
        };
      }
      await txDone(tx);
    },

    async addActivity(entry: ActivityEntry) {
      const tx = db.transaction(ACTIVITY, "readwrite");
      const store = tx.objectStore(ACTIVITY);
      store.add(entry);
      // Trim to the newest ACTIVITY_LIMIT entries (keys are monotonically increasing).
      const countReq = store.count();
      countReq.onsuccess = () => {
        let excess = countReq.result - ACTIVITY_LIMIT;
        if (excess <= 0) return;
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && excess > 0) {
            cursor.delete();
            excess--;
            cursor.continue();
          }
        };
      };
      await txDone(tx);
    },

    async listActivity(limit = ACTIVITY_LIMIT) {
      const store = db.transaction(ACTIVITY, "readonly").objectStore(ACTIVITY);
      const out: ActivityEntry[] = [];
      await new Promise<void>((resolve, reject) => {
        const req = store.openCursor(null, "prev");
        req.onerror = () => reject(req.error ?? new Error("Could not read activity."));
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor && out.length < limit) {
            out.push(cursor.value as ActivityEntry);
            cursor.continue();
          } else resolve();
        };
      });
      return out;
    },

    async putRun(run: SimulationRun) {
      const tx = db.transaction(RUNS, "readwrite");
      tx.objectStore(RUNS).put(structuredClone(run));
      await txDone(tx);
    },
    async listRuns(projectId: Id) {
      const all = (await promisify(db.transaction(RUNS, "readonly").objectStore(RUNS).index("projectId").getAll(projectId))) as SimulationRun[];
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async deleteRun(id: Id) {
      const tx = db.transaction(RUNS, "readwrite");
      tx.objectStore(RUNS).delete(id);
      await txDone(tx);
    },
    async addSnapshot(snapshot: VersionSnapshot) {
      const tx = db.transaction(SNAPSHOTS, "readwrite");
      // add() (not put) fails on an existing key → snapshots can't be overwritten.
      tx.objectStore(SNAPSHOTS).add(structuredClone(snapshot));
      await txDone(tx);
    },
    async listSnapshots(projectId: Id) {
      const all = (await promisify(db.transaction(SNAPSHOTS, "readonly").objectStore(SNAPSHOTS).index("projectId").getAll(projectId))) as VersionSnapshot[];
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async deleteSnapshot(id: Id) {
      const tx = db.transaction(SNAPSHOTS, "readwrite");
      tx.objectStore(SNAPSHOTS).delete(id);
      await txDone(tx);
    },
  };
}
