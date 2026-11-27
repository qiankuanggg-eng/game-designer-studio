import { nowIso } from "./defaults";
import { createId } from "./ids";
import { CURRENT_SCHEMA_VERSION } from "./migrations";
import { fail, type Result } from "./result";
import { parseProjectDocument } from "./schema";
import type { Id, Project, ProjectDocument } from "./types";

/** Serializes a whole project to a pretty-printed, versioned JSON document. */
export function exportProjectJson(project: Project, exportedAt: string = nowIso()): string {
  const doc: ProjectDocument = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    app: "game-designer-studio",
    exportedAt,
    project,
  };
  return JSON.stringify(doc, null, 2);
}

export function exportFileName(project: Project): string {
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
  return `${slug}.gds.json`;
}

/** Parses JSON text into a validated, migrated document. Never throws. */
export function parseProjectJson(text: string): Result<ProjectDocument> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return fail(`The file is not valid JSON (${e instanceof Error ? e.message : "parse error"}).`);
  }
  return parseProjectDocument(raw);
}

/**
 * How an import relates to existing data. The UI must ask before `replace`;
 * `copy` never touches existing projects.
 */
export type ImportPlan =
  | { kind: "new"; project: Project }
  | { kind: "conflict"; incoming: Project; existing: Pick<Project, "id" | "name" | "updatedAt"> };

export function planImport(doc: ProjectDocument, existing: readonly Pick<Project, "id" | "name" | "updatedAt">[]): ImportPlan {
  const match = existing.find((p) => p.id === doc.project.id);
  return match ? { kind: "conflict", incoming: doc.project, existing: match } : { kind: "new", project: doc.project };
}

/**
 * Deep-copies a project with fresh IDs for the project, every character and
 * every skill, remapping skill references. Used for "Import as copy" and
 * "Duplicate project".
 */
export function cloneProjectWithNewIds(project: Project, nameSuffix = " (copy)"): Project {
  const skillMap = new Map<Id, Id>();
  const skills = project.skills.map((s) => {
    const id = createId();
    skillMap.set(s.id, id);
    return { ...s, id, effects: s.effects.map((e) => ({ ...e })) };
  });
  const ts = nowIso();
  return {
    ...project,
    id: createId(),
    name: `${project.name}${nameSuffix}`,
    createdAt: ts,
    updatedAt: ts,
    isSample: false,
    rules: { ...project.rules },
    skills,
    characters: project.characters.map((c) => ({
      ...c,
      id: createId(),
      skillIds: c.skillIds.map((sid) => skillMap.get(sid) ?? sid),
    })),
  };
}
