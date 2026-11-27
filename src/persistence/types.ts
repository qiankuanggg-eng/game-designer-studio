import type { Id, Project, ProjectDocument, VersionSnapshot } from "../domain/types";
import type { SimulationRun } from "../engine/run";

/** Lightweight row for the Workspace project list (avoids loading every project). */
export interface ProjectSummary {
  id: Id;
  name: string;
  description: string;
  isSample: boolean;
  updatedAt: string;
  characterCount: number;
  skillCount: number;
}

export type ActivityKind =
  | "projectCreated"
  | "projectOpened"
  | "projectRenamed"
  | "projectDeleted"
  | "projectImported"
  | "projectExported"
  | "sampleReset"
  | "snapshotCreated";

/** Recent-activity entry. Stored separately from project documents. */
export interface ActivityEntry {
  /** ISO timestamp. */
  at: string;
  kind: ActivityKind;
  projectId: Id;
  projectName: string;
}

/**
 * Storage boundary. The UI/store depends only on this interface, so tests use
 * the in-memory implementation and the app uses IndexedDB.
 * Reads always return migrated, structurally valid documents; corrupted
 * records are reported via `failed` instead of crashing the workspace.
 */
export interface ProjectRepository {
  listProjects(): Promise<{ projects: ProjectSummary[]; failed: { id: string; errors: string[] }[] }>;
  getProject(id: Id): Promise<ProjectDocument | undefined>;
  putProject(project: Project): Promise<void>;
  deleteProject(id: Id): Promise<void>;
  addActivity(entry: ActivityEntry): Promise<void>;
  /** Newest first. */
  listActivity(limit?: number): Promise<ActivityEntry[]>;

  /** Simulation runs (newest first). Deleting a project deletes its runs and snapshots. */
  putRun(run: SimulationRun): Promise<void>;
  listRuns(projectId: Id): Promise<SimulationRun[]>;
  deleteRun(id: Id): Promise<void>;

  /** Version snapshots are immutable: putSnapshot refuses an existing ID. */
  addSnapshot(snapshot: VersionSnapshot): Promise<void>;
  listSnapshots(projectId: Id): Promise<VersionSnapshot[]>;
  deleteSnapshot(id: Id): Promise<void>;
}

export function summarize(project: Project): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    isSample: project.isSample,
    updatedAt: project.updatedAt,
    characterCount: project.characters.length,
    skillCount: project.skills.length,
  };
}

export const ACTIVITY_LIMIT = 50;
