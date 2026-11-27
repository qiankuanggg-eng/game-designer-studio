import { nowIso } from "./defaults";
import { createId } from "./ids";
import type { Character, CombatRules, Project, Skill, VersionSnapshot } from "./types";

/**
 * Immutable version snapshots: characters + skills + rules + engine version.
 * Immutability is enforced in three places: the object is deep-frozen in
 * memory, the repository refuses to overwrite an existing snapshot ID, and
 * there is no update operation anywhere in the app.
 */

export function deepFreeze<T>(value: T): Readonly<T> {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

export function createSnapshot(project: Project, label: string, engineVersion: string, note = ""): VersionSnapshot {
  return deepFreeze({
    id: createId(),
    projectId: project.id,
    label: label.trim() || `Version ${new Date().toLocaleString()}`,
    ...(note.trim() ? { note: note.trim() } : {}),
    createdAt: nowIso(),
    engineVersion,
    rules: structuredClone(project.rules),
    characters: structuredClone(project.characters),
    skills: structuredClone(project.skills),
  });
}

/** A mutable Project built from a snapshot (for running simulations against a version). */
export function snapshotAsProject(project: Project, s: VersionSnapshot): Project {
  return {
    ...project,
    rules: structuredClone(s.rules) as CombatRules,
    characters: structuredClone(s.characters) as Character[],
    skills: structuredClone(s.skills) as Skill[],
  };
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export interface EntityDiff {
  id: string;
  name: string;
  status: "added" | "removed" | "changed";
  changes: FieldChange[];
}

export interface VersionDiff {
  rules: FieldChange[];
  characters: EntityDiff[];
  skills: EntityDiff[];
  /** True when nothing differs. */
  identical: boolean;
}

type Comparable = Pick<VersionSnapshot, "rules" | "characters" | "skills">;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function fieldChanges<T extends object>(before: T, after: T, skip: string[] = []): FieldChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const out: FieldChange[] = [];
  for (const k of keys) {
    if (skip.includes(k)) continue;
    const b = (before as Record<string, unknown>)[k];
    const a = (after as Record<string, unknown>)[k];
    if (!same(b, a)) out.push({ field: k, before: b, after: a });
  }
  return out;
}

function entityDiff<T extends { id: string; name: string }>(before: readonly T[], after: readonly T[], describe?: (e: T) => T): EntityDiff[] {
  const prep = describe ?? ((e: T) => e);
  const bMap = new Map(before.map((e) => [e.id, prep(e)]));
  const aMap = new Map(after.map((e) => [e.id, prep(e)]));
  const out: EntityDiff[] = [];
  for (const [id, b] of bMap) {
    const a = aMap.get(id);
    if (!a) out.push({ id, name: b.name, status: "removed", changes: [] });
    else {
      const changes = fieldChanges(b, a, ["id"]);
      if (changes.length) out.push({ id, name: a.name, status: "changed", changes });
    }
  }
  for (const [id, a] of aMap) if (!bMap.has(id)) out.push({ id, name: a.name, status: "added", changes: [] });
  return out;
}

/** Field-level diff from `before` to `after`. Skill references are shown by name for readability. */
export function diffVersions(before: Comparable, after: Comparable): VersionDiff {
  const names = new Map([...before.skills, ...after.skills].map((s) => [s.id, s.name]));
  const withSkillNames = (c: Character) => ({ ...c, skillIds: c.skillIds.map((id) => names.get(id) ?? id) });
  const rules = fieldChanges(before.rules, after.rules);
  const characters = entityDiff(before.characters, after.characters, withSkillNames);
  const skills = entityDiff(before.skills, after.skills);
  return { rules, characters, skills, identical: rules.length + characters.length + skills.length === 0 };
}
