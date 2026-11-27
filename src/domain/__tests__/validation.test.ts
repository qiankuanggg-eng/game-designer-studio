import { describe, expect, it } from "vitest";
import { createCharacter, createSkill, DEFAULT_RULES } from "../defaults";
import { createSampleProject } from "../sample";
import { validateCharacter, validateProject, validateRules, validateSkill } from "../validation";

const fields = (issues: { field: string }[]) => issues.map((i) => i.field);

describe("validateCharacter", () => {
  it("accepts a valid character", () => {
    expect(validateCharacter(createCharacter())).toEqual([]);
  });

  it("requires positive hp and attackInterval", () => {
    const f = fields(validateCharacter(createCharacter({ hp: 0, attackInterval: -1 })));
    expect(f).toContain("hp");
    expect(f).toContain("attackInterval");
  });

  it("keeps critChance within 0–1 inclusive", () => {
    expect(validateCharacter(createCharacter({ critChance: 0 }))).toEqual([]);
    expect(validateCharacter(createCharacter({ critChance: 1 }))).toEqual([]);
    expect(fields(validateCharacter(createCharacter({ critChance: 1.01 })))).toContain("critChance");
    expect(fields(validateCharacter(createCharacter({ critChance: -0.1 })))).toContain("critChance");
  });

  it("rejects non-finite numbers", () => {
    const f = fields(validateCharacter(createCharacter({ attack: Number.NaN, defense: Number.POSITIVE_INFINITY })));
    expect(f).toContain("attack");
    expect(f).toContain("defense");
  });

  it("flags blank names, non-integer levels, crit multiplier below 1", () => {
    const f = fields(validateCharacter(createCharacter({ name: "  ", level: 1.5, critMultiplier: 0.5 })));
    expect(f).toEqual(["name", "level", "critMultiplier"]);
  });

  it("flags duplicate and dangling skill references", () => {
    const c = createCharacter({ skillIds: ["a", "a", "ghost"] });
    const f = fields(validateCharacter(c, new Set(["a"])));
    expect(f).toEqual(["skillIds.1", "skillIds.2"]);
  });
});

describe("validateSkill", () => {
  it("accepts zero cooldown", () => {
    expect(validateSkill(createSkill({ cooldown: 0 }))).toEqual([]);
  });
  it("rejects negative cooldown, empty effects", () => {
    expect(fields(validateSkill(createSkill({ cooldown: -1, effects: [] })))).toEqual(["cooldown", "effects"]);
  });
  it("validates effect fields with a path", () => {
    const s = createSkill({ effects: [{ type: "damage", multiplier: Number.NaN }] });
    expect(fields(validateSkill(s))).toEqual(["effects.0.multiplier"]);
  });
});

describe("validateRules / validateProject", () => {
  it("accepts defaults", () => {
    expect(validateRules({ ...DEFAULT_RULES })).toEqual([]);
  });
  it("requires positive K and integer maxEvents", () => {
    const f = fields(validateRules({ ...DEFAULT_RULES, ratioK: 0, maxEvents: 2.5 }));
    expect(f).toEqual(["ratioK", "maxEvents"]);
  });
  it("sample project has no issues", () => {
    expect(validateProject(createSampleProject())).toEqual([]);
  });
});
