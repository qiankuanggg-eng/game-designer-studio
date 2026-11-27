import { describe, expect, it } from "vitest";
import { createCharacter, createProject, createSkill } from "../defaults";
import type { Result } from "../result";
import {
  addCharacter,
  addSkill,
  assignSkill,
  deleteCharacter,
  deleteSkill,
  duplicateCharacter,
  duplicateSkill,
  findSkillReferences,
  moveSkill,
  queryCharacters,
  querySkills,
  unassignSkill,
  updateCharacter,
  updateRules,
} from "../operations";
import { createSampleProject } from "../sample";

function unwrap<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.value;
}

describe("character CRUD", () => {
  it("adds, updates, duplicates and deletes without mutating input", () => {
    const p0 = createProject({ name: "Test" });
    const c = createCharacter({ name: "Hero" });
    const p1 = unwrap(addCharacter(p0, c));
    expect(p0.characters).toHaveLength(0);
    expect(p1.characters).toHaveLength(1);

    const p2 = unwrap(updateCharacter(p1, c.id, { hp: 2000 }));
    expect(p2.characters[0]!.hp).toBe(2000);
    expect(p1.characters[0]!.hp).toBe(1000);

    const { project: p3, newId } = unwrap(duplicateCharacter(p2, c.id));
    expect(p3.characters).toHaveLength(2);
    expect(newId === c.id).toBe(false);
    expect(p3.characters[1]!.name).toBe("Hero (copy)");

    const p4 = unwrap(deleteCharacter(p3, c.id));
    expect(p4.characters.map((x) => x.id)).toEqual([newId]);
  });

  it("refuses duplicate IDs and unknown skill references", () => {
    const p = createProject({ name: "T" });
    const c = createCharacter();
    const p1 = unwrap(addCharacter(p, c));
    expect(addCharacter(p1, c).ok).toBe(false);
    expect(addCharacter(p, createCharacter({ skillIds: ["nope"] })).ok).toBe(false);
    expect(updateCharacter(p1, c.id, { skillIds: ["nope"] }).ok).toBe(false);
  });

  it("returns an error for missing entities", () => {
    const p = createProject({ name: "T" });
    expect(updateCharacter(p, "x", { hp: 1 }).ok).toBe(false);
    expect(deleteCharacter(p, "x").ok).toBe(false);
  });
});

describe("skill CRUD and assignment", () => {
  it("assigns, prevents double assignment, reorders priority, unassigns", () => {
    let p = createProject({ name: "T" });
    const a = createSkill({ name: "A" });
    const b = createSkill({ name: "B" });
    const c = createCharacter();
    p = unwrap(addSkill(p, a));
    p = unwrap(addSkill(p, b));
    p = unwrap(addCharacter(p, c));
    p = unwrap(assignSkill(p, c.id, a.id));
    p = unwrap(assignSkill(p, c.id, b.id));
    expect(assignSkill(p, c.id, a.id).ok).toBe(false);
    expect(p.characters[0]!.skillIds).toEqual([a.id, b.id]);

    p = unwrap(moveSkill(p, c.id, 1, 0));
    expect(p.characters[0]!.skillIds).toEqual([b.id, a.id]);
    expect(moveSkill(p, c.id, 0, 5).ok).toBe(false);

    p = unwrap(unassignSkill(p, c.id, b.id));
    expect(p.characters[0]!.skillIds).toEqual([a.id]);
  });

  it("duplicates a skill with a deep-copied effects array", () => {
    let p = unwrap(addSkill(createProject({ name: "T" }), createSkill({ name: "S" })));
    const src = p.skills[0]!;
    const r = unwrap(duplicateSkill(p, src.id));
    p = r.project;
    expect(p.skills).toHaveLength(2);
    expect(p.skills[1]!.effects === src.effects).toBe(false);
    expect(p.skills[1]!.effects).toEqual(src.effects);
  });
});

describe("deleting a referenced skill", () => {
  const sample = createSampleProject();
  const needle = "sample-skill-shadow-needle";

  it("lists which characters reference it", () => {
    expect(findSkillReferences(sample, needle)).toEqual([
      { characterId: "sample-char-assassin", characterName: "Assassin", priority: 1 },
      { characterId: "sample-char-hired-knife", characterName: "Hired Knife", priority: 0 },
    ]);
  });

  it("refuses to delete without explicit removeReferences and leaves data unchanged", () => {
    const r = deleteSkill(sample, needle);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/Assassin/);
    expect(sample.skills.some((s) => s.id === needle)).toBe(true);
  });

  it("removes the skill and every reference when confirmed", () => {
    const p = unwrap(deleteSkill(sample, needle, { removeReferences: true }));
    expect(p.skills.some((s) => s.id === needle)).toBe(false);
    expect(p.characters.find((c) => c.id === "sample-char-assassin")!.skillIds).toEqual(["sample-skill-heartpiercer"]);
    expect(findSkillReferences(p, needle)).toEqual([]);
  });

  it("deletes an unreferenced skill directly", () => {
    let p = unwrap(addSkill(sample, createSkill({ name: "Orphan" })));
    const orphan = p.skills.at(-1)!;
    p = unwrap(deleteSkill(p, orphan.id));
    expect(p.skills).toHaveLength(sample.skills.length);
  });
});

describe("rules", () => {
  it("patches rules immutably", () => {
    const p = createProject({ name: "T" });
    const p2 = updateRules(p, { damageFormula: "subtractive", ratioK: 50 });
    expect(p2.rules.damageFormula).toBe("subtractive");
    expect(p2.rules.ratioK).toBe(50);
    expect(p.rules.damageFormula).toBe("ratio");
  });
});

describe("search / filter / sort", () => {
  const p = createSampleProject();

  it("searches characters by name, class or notes (case-insensitive)", () => {
    expect(queryCharacters(p.characters, { search: "ASSASSIN" }).map((c) => c.name)).toContain("Assassin");
    expect(queryCharacters(p.characters, { search: "brawler" }).map((c) => c.name)).toEqual(["Bandit"]);
  });

  it("filters by class and sorts numerically in both directions", () => {
    expect(queryCharacters(p.characters, { classFilter: "Guardian" }).map((c) => c.name)).toEqual(["Guardian"]);
    expect(queryCharacters(p.characters, { sortKey: "hp", sortDir: "desc" }).map((c) => c.name)).toEqual([
      "Guardian",
      "Swordsman",
      "Warlord's Bodyguard",
      "Bandit",
      "Assassin",
      "Hired Knife",
      "Mountain Thug",
    ]);
    expect(queryCharacters(p.characters, { sortKey: "attackInterval" })[0]!.name).toBe("Assassin");
  });

  it("filters skills by usage and sorts by multiplier", () => {
    const withOrphan = unwrap(addSkill(p, createSkill({ name: "Orphan", effects: [{ type: "damage", multiplier: 9 }] })));
    expect(querySkills(withOrphan, { usage: "unused" }).map((s) => s.name)).toEqual(["Orphan"]);
    expect(querySkills(withOrphan, { usage: "used" })).toHaveLength(5);
    expect(querySkills(withOrphan, { sortKey: "multiplier", sortDir: "desc" })[0]!.name).toBe("Orphan");
  });
});
