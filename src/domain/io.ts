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
 * Deep-copies a project with fresh IDs for the project and every entity
 * (characters, skills, items, encounters, waves), remapping every reference:
 * skill and equipment lists, encounter heroes and wave enemies, matchup targets.
 * Used for "Import as copy".
 */
export function cloneProjectWithNewIds(project: Project, nameSuffix = " (copy)"): Project {
  const remap = new Map<Id, Id>();
  const fresh = (old: Id) => {
    const id = createId();
    remap.set(old, id);
    return id;
  };
  const r = (old: Id) => remap.get(old) ?? old;
  const skills = project.skills.map((s) => ({ ...s, id: fresh(s.id), effects: s.effects.map((e) => ({ ...e })) }));
  const items = project.items.map((i) => ({ ...i, id: fresh(i.id), mods: { ...i.mods } }));
  const characterIds = project.characters.map((c) => fresh(c.id));
  const ts = nowIso();
  return {
    ...project,
    id: createId(),
    name: `${project.name}${nameSuffix}`,
    createdAt: ts,
    updatedAt: ts,
    isSample: false,
    rules: { ...project.rules },
    balance: { ...project.balance, matchups: project.balance.matchups.map((m) => ({ ...m, aId: r(m.aId), bId: r(m.bId), winRate: { ...m.winRate } })) },
    skills,
    items,
    characters: project.characters.map((c, i) => ({ ...c, id: characterIds[i]!, skillIds: c.skillIds.map(r), equipmentIds: c.equipmentIds.map(r) })),
    encounters: project.encounters.map((e) => ({
      ...e,
      id: createId(),
      heroId: e.heroId ? r(e.heroId) : "",
      waves: e.waves.map((w) => ({ ...w, id: createId(), enemyIds: w.enemyIds.map(r) })),
    })),
  };
}
