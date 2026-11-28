import { CURRENT_SCHEMA_VERSION, migrateToCurrent } from "./migrations";
import { fail, ok, type Result } from "./result";
import { STAT_KEYS } from "./types";
import type {
  BalanceTargets,
  Character,
  Encounter,
  Item,
  CombatRules,
  DamageFormula,
  Effect,
  Project,
  ProjectDocument,
  Skill,
} from "./types";

/**
 * Structural parsing of untrusted JSON into a typed ProjectDocument.
 *
 * Blocks on: wrong types, missing fields, non-finite numbers, unknown effect
 * types, duplicate IDs, and dangling skill references. Does NOT block on value
 * ranges (e.g. negative HP) — those are value issues reported by
 * validation.ts so a half-finished project can still round-trip.
 *
 * Error messages are written for designers: they name the entity and field.
 */

type Json = Record<string, unknown>;
const MAX_ERRORS = 20;

class Collector {
  errors: string[] = [];
  add(path: string, msg: string): void {
    if (this.errors.length < MAX_ERRORS) this.errors.push(`${path}: ${msg}`);
  }
}

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function str(c: Collector, o: Json, key: string, path: string, fallback?: string): string {
  const v = o[key];
  if (typeof v === "string") return v;
  if (v === undefined && fallback !== undefined) return fallback;
  c.add(`${path}.${key}`, v === undefined ? "is missing" : "must be text");
  return fallback ?? "";
}

function num(c: Collector, o: Json, key: string, path: string): number {
  const v = o[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  c.add(`${path}.${key}`, v === undefined ? "is missing" : "must be a finite number");
  return 0;
}

function bool(c: Collector, o: Json, key: string, path: string, fallback?: boolean): boolean {
  const v = o[key];
  if (typeof v === "boolean") return v;
  if (v === undefined && fallback !== undefined) return fallback;
  c.add(`${path}.${key}`, v === undefined ? "is missing" : "must be true or false");
  return fallback ?? false;
}

function arr(c: Collector, o: Json, key: string, path: string): unknown[] {
  const v = o[key];
  if (Array.isArray(v)) return v;
  c.add(`${path}.${key}`, v === undefined ? "is missing" : "must be a list");
  return [];
}

function label(o: Json, fallback: string): string {
  return typeof o.name === "string" && o.name.trim() ? `${fallback} "${o.name}"` : fallback;
}

function parseEffect(c: Collector, raw: unknown, path: string): Effect | null {
  if (!isObject(raw)) {
    c.add(path, "must be an object");
    return null;
  }
  switch (raw.type) {
    case "damage":
      return { type: "damage", multiplier: num(c, raw, "multiplier", path) };
    case "trueDamage":
      return { type: "trueDamage", multiplier: num(c, raw, "multiplier", path) };
    case "armorBreak":
      return { type: "armorBreak", amount: num(c, raw, "amount", path), duration: num(c, raw, "duration", path) };
    default:
      c.add(`${path}.type`, `unsupported effect type ${JSON.stringify(raw.type)}`);
      return null;
  }
}

function parseSkill(c: Collector, raw: unknown, index: number): Skill | null {
  if (!isObject(raw)) {
    c.add(`skills[${index}]`, "must be an object");
    return null;
  }
  const path = label(raw, `skills[${index}]`);
  const effects = arr(c, raw, "effects", path)
    .map((e, i) => parseEffect(c, e, `${path}.effects[${i}]`))
    .filter((e): e is Effect => e !== null);
  return {
    id: str(c, raw, "id", path),
    name: str(c, raw, "name", path),
    description: str(c, raw, "description", path, ""),
    cooldown: num(c, raw, "cooldown", path),
    canCrit: bool(c, raw, "canCrit", path, true),
    effects,
  };
}

function parseCharacter(c: Collector, raw: unknown, index: number): Character | null {
  if (!isObject(raw)) {
    c.add(`characters[${index}]`, "must be an object");
    return null;
  }
  const path = label(raw, `characters[${index}]`);
  const skillIds = arr(c, raw, "skillIds", path).filter((s, i): s is string => {
    if (typeof s === "string") return true;
    c.add(`${path}.skillIds[${i}]`, "must be a skill ID (text)");
    return false;
  });
  const equipmentIds = arr(c, raw, "equipmentIds", path).filter((s, i): s is string => {
    if (typeof s === "string") return true;
    c.add(`${path}.equipmentIds[${i}]`, "must be an item ID (text)");
    return false;
  });
  return {
    id: str(c, raw, "id", path),
    name: str(c, raw, "name", path),
    class: str(c, raw, "class", path, ""),
    level: num(c, raw, "level", path),
    hp: num(c, raw, "hp", path),
    attack: num(c, raw, "attack", path),
    defense: num(c, raw, "defense", path),
    attackInterval: num(c, raw, "attackInterval", path),
    critChance: num(c, raw, "critChance", path),
    critMultiplier: num(c, raw, "critMultiplier", path),
    skillIds,
    equipmentIds,
    notes: str(c, raw, "notes", path, ""),
  };
}

function parseItem(c: Collector, raw: unknown, index: number): Item | null {
  if (!isObject(raw)) {
    c.add(`items[${index}]`, "must be an object");
    return null;
  }
  const path = label(raw, `items[${index}]`);
  const modsRaw = isObject(raw.mods) ? raw.mods : (c.add(`${path}.mods`, "must be an object"), {});
  const mods = Object.fromEntries(STAT_KEYS.map((k) => [k, num(c, modsRaw, k, `${path}.mods`)])) as unknown as Item["mods"];
  return {
    id: str(c, raw, "id", path),
    name: str(c, raw, "name", path),
    description: str(c, raw, "description", path, ""),
    slot: str(c, raw, "slot", path, ""),
    mods,
    cost: num(c, raw, "cost", path),
  };
}

function parseEncounter(c: Collector, raw: unknown, index: number): Encounter | null {
  if (!isObject(raw)) {
    c.add(`encounters[${index}]`, "must be an object");
    return null;
  }
  const path = label(raw, `encounters[${index}]`);
  return {
    id: str(c, raw, "id", path),
    name: str(c, raw, "name", path),
    description: str(c, raw, "description", path, ""),
    heroId: str(c, raw, "heroId", path, ""),
    healBetweenWaves: num(c, raw, "healBetweenWaves", path),
    waves: arr(c, raw, "waves", path).flatMap((w, i) => {
      const wp = `${path}.waves[${i}]`;
      if (!isObject(w)) return c.add(wp, "must be an object"), [];
      return [
        {
          id: str(c, w, "id", wp),
          name: str(c, w, "name", wp, ""),
          enemyIds: arr(c, w, "enemyIds", wp).filter((e): e is string => typeof e === "string" || (c.add(`${wp}.enemyIds`, "must contain character IDs"), false)),
          reward: num(c, w, "reward", wp),
        },
      ];
    }),
  };
}

function parseRules(c: Collector, raw: unknown): CombatRules {
  const path = "rules";
  if (!isObject(raw)) {
    c.add(path, "must be an object");
    return { damageFormula: "ratio", ratioK: 100, maxBattleTime: 300, maxEvents: 10000 };
  }
  let damageFormula: DamageFormula = "ratio";
  if (raw.damageFormula === "subtractive" || raw.damageFormula === "ratio") damageFormula = raw.damageFormula;
  else c.add(`${path}.damageFormula`, 'must be "subtractive" or "ratio"');
  return {
    damageFormula,
    ratioK: num(c, raw, "ratioK", path),
    maxBattleTime: num(c, raw, "maxBattleTime", path),
    maxEvents: num(c, raw, "maxEvents", path),
  };
}

function parseRange(c: Collector, raw: unknown, path: string): { min: number; max: number } | null {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw)) {
    c.add(path, "must be an object with min and max, or null");
    return null;
  }
  return { min: num(c, raw, "min", path), max: num(c, raw, "max", path) };
}

function parseBalance(c: Collector, raw: unknown): BalanceTargets {
  const path = "balance";
  if (!isObject(raw)) {
    c.add(path, "must be an object");
    return { winRate: null, maxDrawRate: null, durationS: null, matchups: [] };
  }
  const maxDraw = raw.maxDrawRate;
  if (maxDraw !== null && maxDraw !== undefined && !(typeof maxDraw === "number" && Number.isFinite(maxDraw)))
    c.add(`${path}.maxDrawRate`, "must be a finite number or null");
  return {
    winRate: parseRange(c, raw.winRate, `${path}.winRate`),
    maxDrawRate: typeof maxDraw === "number" && Number.isFinite(maxDraw) ? maxDraw : null,
    durationS: parseRange(c, raw.durationS, `${path}.durationS`),
    matchups: arr(c, raw, "matchups", path).flatMap((m, i) => {
      const mp = `${path}.matchups[${i}]`;
      if (!isObject(m)) {
        c.add(mp, "must be an object");
        return [];
      }
      const winRate = parseRange(c, m.winRate, `${mp}.winRate`);
      if (!winRate) {
        c.add(`${mp}.winRate`, "is required");
        return [];
      }
      return [{ aId: str(c, m, "aId", mp), bId: str(c, m, "bId", mp), winRate, note: str(c, m, "note", mp, "") }];
    }),
  };
}

function checkReferences(c: Collector, project: Project): void {
  const ids = new Map<string, string>();
  const claim = (id: string, owner: string) => {
    if (id.trim() === "") return c.add(owner, "has an empty ID");
    const prev = ids.get(id);
    if (prev) c.add(owner, `has the same ID as ${prev}`);
    else ids.set(id, owner);
  };
  project.skills.forEach((s) => claim(s.id, `Skill "${s.name}"`));
  project.characters.forEach((ch) => claim(ch.id, `Character "${ch.name}"`));

  const skillIds = new Set(project.skills.map((s) => s.id));
  for (const ch of project.characters) {
    const seen = new Set<string>();
    for (const sid of ch.skillIds) {
      if (!skillIds.has(sid)) c.add(`Character "${ch.name}"`, `references missing skill ID "${sid}"`);
      if (seen.has(sid)) c.add(`Character "${ch.name}"`, `lists skill ID "${sid}" more than once`);
      seen.add(sid);
    }
  }
  const charIds = new Set(project.characters.map((ch) => ch.id));
  project.balance.matchups.forEach((m, i) => {
    if (!charIds.has(m.aId) || !charIds.has(m.bId)) c.add(`balance.matchups[${i}]`, "references a missing character");
  });
  project.items.forEach((it) => claim(it.id, `Item "${it.name}"`));
  project.encounters.forEach((e) => claim(e.id, `Encounter "${e.name}"`));
  const itemIds = new Set(project.items.map((it) => it.id));
  for (const ch of project.characters) {
    for (const iid of ch.equipmentIds) if (!itemIds.has(iid)) c.add(`Character "${ch.name}"`, `equips missing item ID "${iid}"`);
    if (new Set(ch.equipmentIds).size !== ch.equipmentIds.length) c.add(`Character "${ch.name}"`, "equips the same item more than once");
  }
  for (const e of project.encounters) {
    if (e.heroId && !charIds.has(e.heroId)) c.add(`Encounter "${e.name}"`, `hero references missing character "${e.heroId}"`);
    for (const w of e.waves) for (const id of w.enemyIds) if (!charIds.has(id)) c.add(`Encounter "${e.name}"`, `wave "${w.name}" references missing character "${id}"`);
  }
}

/** Parses any supported schema version, migrating to current first. */
export function parseProjectDocument(raw: unknown): Result<ProjectDocument> {
  const migrated = migrateToCurrent(raw);
  if (!migrated.ok) return migrated;
  const doc = migrated.value;

  if (doc.app !== undefined && doc.app !== "game-designer-studio")
    return fail(`This file belongs to a different app (${JSON.stringify(doc.app)}).`);
  if (!isObject(doc.project)) return fail('The file is missing its "project" object.');

  const c = new Collector();
  const p = doc.project;
  const project: Project = {
    id: str(c, p, "id", "project"),
    name: str(c, p, "name", "project"),
    description: str(c, p, "description", "project", ""),
    createdAt: str(c, p, "createdAt", "project"),
    updatedAt: str(c, p, "updatedAt", "project"),
    isSample: bool(c, p, "isSample", "project", false),
    rules: parseRules(c, p.rules),
    balance: parseBalance(c, p.balance),
    skills: arr(c, p, "skills", "project")
      .map((s, i) => parseSkill(c, s, i))
      .filter((s): s is Skill => s !== null),
    characters: arr(c, p, "characters", "project")
      .map((ch, i) => parseCharacter(c, ch, i))
      .filter((ch): ch is Character => ch !== null),
    items: arr(c, p, "items", "project")
      .map((it, i) => parseItem(c, it, i))
      .filter((it): it is Item => it !== null),
    encounters: arr(c, p, "encounters", "project")
      .map((e, i) => parseEncounter(c, e, i))
      .filter((e): e is Encounter => e !== null),
  };
  for (const key of ["createdAt", "updatedAt"] as const)
    if (project[key] && Number.isNaN(Date.parse(project[key]))) c.add(`project.${key}`, "is not a valid date");

  if (c.errors.length === 0) checkReferences(c, project);
  if (c.errors.length > 0) {
    if (c.errors.length >= MAX_ERRORS) c.errors.push(`…stopped after ${MAX_ERRORS} problems.`);
    return { ok: false, errors: c.errors };
  }
  return ok({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    app: "game-designer-studio",
    ...(typeof doc.exportedAt === "string" ? { exportedAt: doc.exportedAt } : {}),
    project,
  });
}
