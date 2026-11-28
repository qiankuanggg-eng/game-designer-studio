import { describe, expect, it } from "vitest";
import { createCharacter, createSkill } from "../defaults";
import { createSampleProject } from "../sample";
import { computeProjectStats } from "../stats";

describe("computeProjectStats", () => {
  it("derives counts from the sample project", () => {
    const s = computeProjectStats(createSampleProject());
    expect(s.characterCount).toBe(7);
    expect(s.skillCount).toBe(6);
    expect(s.unusedSkills).toEqual([]);
    expect(s.issueCount).toBe(0);
    expect(s.charactersWithoutSkills).toBe(1); // Mountain Thug only basic-attacks
  });

  it("counts unused skills and validation issues", () => {
    const p = createSampleProject();
    p.skills.push(createSkill({ name: "Unused" }));
    p.characters.push(createCharacter({ name: "Broken", hp: -1, critChance: 2, class: "" }));
    const s = computeProjectStats(p);
    expect(s.unusedSkills.map((x) => x.name)).toEqual(["Unused"]);
    expect(s.issueCount).toBe(2);
    expect(s.charactersWithoutSkills).toBe(2);
    expect(s.classes.find((c) => c.name === "Unassigned")?.count).toBe(1);
  });
});
