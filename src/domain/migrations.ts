import { DEFAULT_RULES } from "./defaults";
import { fail, ok, type Result } from "./result";

/**
 * Schema versioning.
 *
 *   v0 — legacy/hand-written: a bare project object with no envelope and no
 *        `schemaVersion`; `rules` and `isSample` may be missing.
 *   v1 — `{ schemaVersion: 1, app, project }` envelope.
 *   v2 — adds `project.balance` (balance targets; all unset by default).
 *   v3 — adds `project.items`, `project.encounters` and `character.equipmentIds`.
 *
 * Migrations operate on untyped JSON and run in order until the document
 * reaches CURRENT_SCHEMA_VERSION. Structural validation happens afterwards in
 * schema.ts, so a migration only has to reshape data, not fully validate it.
 *
 * To add v2: bump CURRENT_SCHEMA_VERSION, append `{ from: 1, to: 2, migrate }`,
 * and add a fixture test in migrations.test.ts. Never edit a shipped migration.
 */

export const CURRENT_SCHEMA_VERSION = 3;

type Json = Record<string, unknown>;

export interface Migration {
  from: number;
  to: number;
  description: string;
  migrate: (doc: Json) => Json;
}

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export const MIGRATIONS: readonly Migration[] = [
  {
    from: 0,
    to: 1,
    description: "Wrap bare project in a versioned envelope; fill default rules and isSample.",
    migrate(doc) {
      const project: Json = { ...doc };
      project.rules = isObject(project.rules) ? { ...DEFAULT_RULES, ...project.rules } : { ...DEFAULT_RULES };
      if (typeof project.isSample !== "boolean") project.isSample = false;
      return { schemaVersion: 1, app: "game-designer-studio", project };
    },
  },
  {
    from: 1,
    to: 2,
    description: "Add balance targets (unset: no target is assumed).",
    migrate(doc) {
      const project = isObject(doc.project) ? { ...doc.project } : doc.project;
      if (isObject(project) && !isObject(project.balance)) project.balance = { winRate: null, maxDrawRate: null, durationS: null, matchups: [] };
      return { ...doc, schemaVersion: 2, project };
    },
  },
  {
    from: 2,
    to: 3,
    description: "Add equipment items, encounters, and per-character equipment lists.",
    migrate(doc) {
      if (!isObject(doc.project)) return { ...doc, schemaVersion: 3 };
      const project: Json = { ...doc.project };
      if (!Array.isArray(project.items)) project.items = [];
      if (!Array.isArray(project.encounters)) project.encounters = [];
      if (Array.isArray(project.characters))
        project.characters = project.characters.map((c: unknown) => (isObject(c) && !Array.isArray(c.equipmentIds) ? { ...c, equipmentIds: [] } : c));
      return { ...doc, schemaVersion: 3, project };
    },
  },
];

/** Returns the detected schema version, or an error message. */
export function detectSchemaVersion(raw: unknown): Result<number> {
  if (!isObject(raw)) return fail("The file does not contain a JSON object.");
  if ("schemaVersion" in raw) {
    const v = raw.schemaVersion;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0)
      return fail(`"schemaVersion" must be a non-negative integer (found ${JSON.stringify(v)}).`);
    return ok(v);
  }
  if ("project" in raw) return fail('The file has a "project" field but no "schemaVersion".');
  if (Array.isArray(raw.characters) || Array.isArray(raw.skills)) return ok(0);
  return fail("This does not look like a Game Designer Studio project file.");
}

export function migrateToCurrent(raw: unknown, migrations: readonly Migration[] = MIGRATIONS): Result<Json> {
  const detected = detectSchemaVersion(raw);
  if (!detected.ok) return detected;
  let version = detected.value;
  if (version > CURRENT_SCHEMA_VERSION)
    return fail(
      `This file uses schema version ${version}, but this app supports up to version ${CURRENT_SCHEMA_VERSION}. Update the app to open it.`,
    );

  let doc = raw as Json;
  while (version < CURRENT_SCHEMA_VERSION) {
    const step = migrations.find((m) => m.from === version);
    if (!step) return fail(`No migration available from schema version ${version}.`);
    try {
      doc = step.migrate(doc);
    } catch (e) {
      return fail(`Migration v${step.from}→v${step.to} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (doc.schemaVersion !== step.to)
      return fail(`Migration v${step.from}→v${step.to} did not set schemaVersion to ${step.to}.`);
    version = step.to;
  }
  return ok(doc);
}
