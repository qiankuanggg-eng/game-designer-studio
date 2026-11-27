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

  it.todo("v1 → v2: add a fixture here when schema v2 ships");
});
