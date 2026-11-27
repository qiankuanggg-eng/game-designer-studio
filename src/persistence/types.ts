import type { Id, Project, ProjectDocument } from "../domain/types";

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
  | "sampleReset";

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
