import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION, detectSchemaVersion, migrateToCurrent, type Migration } from "../migrations";
import { parseProjectDocument } from "../schema";

/** A hand-written v0 file: bare project, no envelope, no rules. */
const V0_FIXTURE = {
  id: "legacy-1",
  name: "Legacy",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  skills: [{ id: "s1", name: "Slash", cooldown: 2, canCrit: true, effects: [{ type: "damage", multiplier: 1.5 }] }],
  characters: [
    {
      id: "c1",
      name: "Old Hero",
      level: 1,
      hp: 100,
      attack: 10,
      defense: 1,
      attackInterval: 1,
      critChance: 0.1,
      critMultiplier: 1.5,
      skillIds: ["s1"],
    },
  ],
};

describe("schema version detection", () => {
  it("detects v0 bare projects and explicit versions", () => {
    expect(detectSchemaVersion(V0_FIXTURE)).toEqual({ ok: true, value: 0 });
    expect(detectSchemaVersion({ schemaVersion: 1, project: {} })).toEqual({ ok: true, value: 1 });
  });
  it("rejects non-objects and malformed versions", () => {
    expect(detectSchemaVersion([]).ok).toBe(false);
    expect(detectSchemaVersion({ schemaVersion: "1" }).ok).toBe(false);
    expect(detectSchemaVersion({ project: {} }).ok).toBe(false);
    expect(detectSchemaVersion({ hello: "world" }).ok).toBe(false);
  });
});

describe("migration v0 → v1", () => {
  it("wraps, fills defaults, and produces a valid current document", () => {
    const r = parseProjectDocument(V0_FIXTURE);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(r.value.project.rules.damageFormula).toBe("ratio");
    expect(r.value.project.rules.ratioK).toBe(100);
    expect(r.value.project.isSample).toBe(false);
    expect(r.value.project.characters[0]!.class).toBe("");
    expect(r.value.project.characters[0]!.notes).toBe("");
  });

  it("does not mutate the input", () => {
    const input = structuredClone(V0_FIXTURE);
    migrateToCurrent(input);
    expect(input).toEqual(V0_FIXTURE);
  });
});

describe("migration runner (skeleton for future versions)", () => {
  it("reports a missing step", () => {
    const r = migrateToCurrent(V0_FIXTURE, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/No migration available from schema version 0/);
  });

  it("reports a step that forgets to bump schemaVersion", () => {
    const broken: Migration[] = [{ from: 0, to: 1, description: "broken", migrate: (d) => ({ ...d }) }];
    expect(migrateToCurrent(V0_FIXTURE, broken).ok).toBe(false);
  });

  it("catches a throwing step", () => {
    const throwing: Migration[] = [
      {
        from: 0,
        to: 1,
        description: "throws",
        migrate: () => {
          throw new Error("boom");
        },
      },
    ];
    const r = migrateToCurrent(V0_FIXTURE, throwing);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/boom/);
  });

  it("migrates a full chain v0 → v1 → v2", () => {
    const r = migrateToCurrent(V0_FIXTURE);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.value.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });
});

/** A real v1 file as exported by M1 (no balance targets). */
const V1_FIXTURE = {
  schemaVersion: 1,
  app: "game-designer-studio",
  exportedAt: "2026-11-27T12:00:00.000Z",
  project: { ...V0_FIXTURE, description: "", isSample: false, rules: { damageFormula: "ratio", ratioK: 100, maxBattleTime: 300, maxEvents: 10000 } },
};

describe("migration v1 → v2 (balance targets)", () => {
  it("adds unset balance targets — no default 50% target is assumed", () => {
    const r = parseProjectDocument(V1_FIXTURE);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(r.value.project.balance).toEqual({ winRate: null, maxDrawRate: null, durationS: null, matchups: [] });
    expect(r.value.project.characters[0]!.name).toBe("Old Hero");
  });

  it("keeps existing balance data if a v1 file somehow already has it", () => {
    const withBalance = structuredClone(V1_FIXTURE) as typeof V1_FIXTURE & { project: { balance?: unknown } };
    withBalance.project.balance = { winRate: { min: 0.4, max: 0.6 }, maxDrawRate: null, durationS: null, matchups: [] };
    const r = parseProjectDocument(withBalance);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.value.project.balance.winRate).toEqual({ min: 0.4, max: 0.6 });
  });
});
