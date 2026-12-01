import { beforeAll, describe, expect, it } from "vitest";
import { msg, placeholders, registerZh, translate } from "../core";
import { zh } from "../zh";
import { createSampleProject } from "@/domain/sample";
import { issuesByField, validateCharacter, validateEncounter } from "@/domain/validation";
import { createCharacter, createEncounter } from "@/domain/defaults";

beforeAll(() => registerZh(zh));

describe("i18n dictionary", () => {
  it("every Chinese string keeps exactly the placeholders of its English key", () => {
    const bad = Object.entries(zh).filter(([k, v]) => placeholders(k).join() !== placeholders(v).join());
    expect(bad).toEqual([]);
  });

  it("no Chinese entry is empty", () => {
    expect(Object.entries(zh).filter(([, v]) => v.trim() === "")).toEqual([]);
  });

  it("English is the key itself; params, including nested descriptors, are filled in", () => {
    const m = msg("{label} must be greater than 0.", { label: msg("HP") });
    expect(translate("en", m.k, m.p)).toBe("HP must be greater than 0.");
    expect(translate("zh", m.k, m.p)).toBe("生命值必须大于 0。");
  });
});

describe("translated validation", () => {
  it("keeps English `message` and renders the same issue in Chinese on request", () => {
    const c = { ...createCharacter(), hp: 0 };
    const issues = validateCharacter(c);
    expect(issues.find((i) => i.field === "hp")!.message).toBe("HP must be greater than 0.");
    expect(issuesByField(issues, "zh").hp).toEqual(["生命值必须大于 0。"]);
  });

  it("numbers in templates survive translation", () => {
    const e = { ...createEncounter(), waves: [{ id: "w", name: "", enemyIds: [], reward: -1 }] };
    const byField = issuesByField(validateEncounter(e, new Set()), "zh");
    expect(byField["waves.0.enemyIds"]).toEqual(["第 1 波没有敌人。"]);
    expect(byField["waves.0.reward"]).toEqual(["第 1 波奖励不能为负数。"]);
  });
});

describe("Chinese sample project", () => {
  const strip = (p: ReturnType<typeof createSampleProject>) =>
    JSON.stringify(p, (k, v) => (["name", "description", "notes", "class", "slot", "createdAt", "updatedAt"].includes(k) ? undefined : v));

  it("differs from the English sample only in display text — IDs and every number are identical", () => {
    const en = createSampleProject("en");
    const cn = createSampleProject("zh");
    expect(strip(cn)).toBe(strip(en));
    expect(cn.characters.map((c) => c.name)).toEqual(["剑客", "山贼", "刺客", "铁卫", "山匪喽啰", "雇佣刀客", "节度使亲卫"]);
    expect(cn.encounters[0]!.waves.map((w) => w.name)).toEqual(["哨探", "喽啰二人", "雇佣刀客", "刀客与喽啰", "亲卫"]);
  });

  it("every sample entity has a Chinese name", () => {
    const cn = createSampleProject("zh");
    const names = [...cn.characters, ...cn.skills, ...cn.items, ...cn.encounters, ...cn.encounters.flatMap((e) => e.waves)].map((x) => x.name);
    expect(names.filter((n) => !/[一-鿿]/.test(n))).toEqual([]);
  });
});
