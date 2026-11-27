import { CURRENT_SCHEMA_VERSION } from "../domain/migrations";
import { parseProjectDocument } from "../domain/schema";
import type { Id, Project, ProjectDocument, VersionSnapshot } from "../domain/types";
import type { SimulationRun } from "../engine/run";
import { ACTIVITY_LIMIT, summarize, type ActivityEntry, type ProjectRepository } from "./types";

/**
 * In-memory repository with the same semantics as the IndexedDB one:
 * stores JSON-serialized documents (so tests catch non-serializable data)
 * and parses/migrates on read.
 */
export function createMemoryRepository(seed: Record<string, unknown> = {}): ProjectRepository {
  const records = new Map<string, string>(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)]));
  let activity: ActivityEntry[] = [];
  const runs = new Map<string, string>();
  const snapshots = new Map<string, string>();

  const read = (id: string) => {
    const raw = records.get(id);
    return raw === undefined ? undefined : parseProjectDocument(JSON.parse(raw));
  };

  return {
    async listProjects() {
      const projects = [];
      const failed = [];
      for (const id of records.keys()) {
        const r = read(id);
        if (r?.ok) projects.push(summarize(r.value.project));
        else if (r) failed.push({ id, errors: r.errors });
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { projects, failed };
    },
    async getProject(id: Id): Promise<ProjectDocument | undefined> {
      const r = read(id);
      if (!r) return undefined;
      if (!r.ok) throw new Error(`Project ${id} is corrupted: ${r.errors.join("; ")}`);
      return r.value;
    },
    async putProject(project: Project) {
      const doc: ProjectDocument = { schemaVersion: CURRENT_SCHEMA_VERSION, app: "game-designer-studio", project };
      records.set(project.id, JSON.stringify(doc));
    },
    async deleteProject(id: Id) {
      records.delete(id);
      for (const [k, v] of runs) if ((JSON.parse(v) as SimulationRun).projectId === id) runs.delete(k);
      for (const [k, v] of snapshots) if ((JSON.parse(v) as VersionSnapshot).projectId === id) snapshots.delete(k);
    },
    async addActivity(entry: ActivityEntry) {
      activity = [entry, ...activity].slice(0, ACTIVITY_LIMIT);
    },
    async listActivity(limit = ACTIVITY_LIMIT) {
      return activity.slice(0, limit);
    },
    async putRun(run) {
      runs.set(run.id, JSON.stringify(run));
    },
    async listRuns(projectId) {
      return [...runs.values()]
        .map((v) => JSON.parse(v) as SimulationRun)
        .filter((r) => r.projectId === projectId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async deleteRun(id) {
      runs.delete(id);
    },
    async addSnapshot(s) {
      if (snapshots.has(s.id)) throw new Error("Snapshots are immutable; this ID already exists.");
      snapshots.set(s.id, JSON.stringify(s));
    },
    async listSnapshots(projectId) {
      return [...snapshots.values()]
        .map((v) => JSON.parse(v) as VersionSnapshot)
        .filter((s) => s.projectId === projectId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async deleteSnapshot(id) {
      snapshots.delete(id);
    },
  };
}
