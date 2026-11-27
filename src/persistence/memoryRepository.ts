import { CURRENT_SCHEMA_VERSION } from "../domain/migrations";
import { parseProjectDocument } from "../domain/schema";
import type { Id, Project, ProjectDocument } from "../domain/types";
import { ACTIVITY_LIMIT, summarize, type ActivityEntry, type ProjectRepository } from "./types";

/**
 * In-memory repository with the same semantics as the IndexedDB one:
 * stores JSON-serialized documents (so tests catch non-serializable data)
 * and parses/migrates on read.
 */
export function createMemoryRepository(seed: Record<string, unknown> = {}): ProjectRepository {
  const records = new Map<string, string>(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)]));
  let activity: ActivityEntry[] = [];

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
    },
    async addActivity(entry: ActivityEntry) {
      activity = [entry, ...activity].slice(0, ACTIVITY_LIMIT);
    },
    async listActivity(limit = ACTIVITY_LIMIT) {
      return activity.slice(0, limit);
    },
  };
}
