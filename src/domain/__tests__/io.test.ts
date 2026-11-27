import { describe, expect, it } from "vitest";
import { cloneProjectWithNewIds, exportFileName, exportProjectJson, parseProjectJson, planImport } from "../io";
import { CURRENT_SCHEMA_VERSION } from "../migrations";
import { createSampleProject } from "../sample";

describe("JSON export / import round-trip", () => {
  it("exports and re-imports an identical project", () => {
    const project = createSampleProject();
    const text = exportProjectJson(project, "2026-01-01T00:00:00.000Z");
    const parsed = parseProjectJson(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.project).toEqual(project);
      expect(parsed.value.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(parsed.value.exportedAt).toBe("2026-01-01T00:00:00.000Z");
    }
  });

  it("is stable across a second round-trip", () => {
    const first = exportProjectJson(createSampleProject(), "t");
    const again = parseProjectJson(first);
    if (!again.ok) throw new Error(again.errors.join());
    expect(exportProjectJson(again.value.project, "t")).toBe(first);
  });

  it("makes a filesystem-safe file name", () => {
    expect(exportFileName({ ...createSampleProject(), name: "Dark Wuxia (Sample)!" })).toBe("dark-wuxia-sample.gds.json");
  });
});

describe("import validation", () => {
  const good = () => JSON.parse(exportProjectJson(createSampleProject())) as { project: Record<string, unknown> } & Record<string, unknown>;

  it("reports invalid JSON readably", () => {
    const r = parseProjectJson("{ nope");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/not valid JSON/);
  });

  it("rejects files from a newer schema version", () => {
    const r = parseProjectJson(JSON.stringify({ ...good(), schemaVersion: 99 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/version 99/);
  });

  it("rejects wrong field types with the entity name in the message", () => {
    const doc = good();
    const chars = doc.project.characters as Record<string, unknown>[];
    chars[0]!.hp = "lots";
    const r = parseProjectJson(JSON.stringify(doc));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toBe('characters[0] "Swordsman".hp: must be a finite number');
  });

  it("rejects dangling skill references and duplicate IDs", () => {
    const doc = good();
    const chars = doc.project.characters as Record<string, unknown>[];
    chars[0]!.skillIds = ["ghost-skill"];
    chars[1]!.id = chars[2]!.id;
    const r = parseProjectJson(JSON.stringify(doc));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.some((e) => e.includes("ghost-skill"))).toBe(true);
      expect(r.errors.some((e) => e.includes("same ID"))).toBe(true);
    }
  });

  it("rejects unknown effect types", () => {
    const doc = good();
    const skills = doc.project.skills as Record<string, unknown>[];
    skills[0]!.effects = [{ type: "teleport" }];
    const r = parseProjectJson(JSON.stringify(doc));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/unsupported effect type "teleport"/);
  });

  it("accepts out-of-range values (they are validation issues, not structural errors)", () => {
    const doc = good();
    (doc.project.characters as Record<string, unknown>[])[0]!.hp = -5;
    expect(parseProjectJson(JSON.stringify(doc)).ok).toBe(true);
  });
});

describe("import planning", () => {
  it("detects an ID conflict so the UI can ask before replacing", () => {
    const p = createSampleProject();
    const doc = parseProjectJson(exportProjectJson(p));
    if (!doc.ok) throw new Error();
    expect(planImport(doc.value, []).kind).toBe("new");
    expect(planImport(doc.value, [p]).kind).toBe("conflict");
  });

  it("import-as-copy gets fresh IDs and remapped references", () => {
    const p = createSampleProject();
    const copy = cloneProjectWithNewIds(p);
    expect(copy.id === p.id).toBe(false);
    expect(copy.isSample).toBe(false);
    const oldIds = new Set([...p.skills, ...p.characters].map((x) => x.id));
    expect([...copy.skills, ...copy.characters].some((x) => oldIds.has(x.id))).toBe(false);
    const newSkillIds = new Set(copy.skills.map((s) => s.id));
    expect(copy.characters.every((c) => c.skillIds.every((s) => newSkillIds.has(s)))).toBe(true);
    // Encounters and items are remapped too (regression: M4 copy kept old character IDs).
    const newCharIds = new Set(copy.characters.map((c) => c.id));
    const enc = copy.encounters[0]!;
    expect(newCharIds.has(enc.heroId)).toBe(true);
    expect(enc.waves.flatMap((w) => w.enemyIds).every((id) => newCharIds.has(id))).toBe(true);
    expect([...copy.items, ...copy.encounters].some((x) => oldIds.has(x.id))).toBe(false);
    // Copy must still be importable.
    expect(parseProjectJson(exportProjectJson(copy)).ok).toBe(true);
  });
});

describe("balance targets in import", () => {
  it("rejects matchup targets that reference missing characters", () => {
    const doc = JSON.parse(exportProjectJson(createSampleProject())) as { project: { balance: { matchups: unknown[] } } };
    doc.project.balance.matchups = [{ aId: "ghost", bId: "sample-char-bandit", winRate: { min: 0.4, max: 0.6 }, note: "" }];
    const r = parseProjectJson(JSON.stringify(doc));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/missing character/);
  });
});
