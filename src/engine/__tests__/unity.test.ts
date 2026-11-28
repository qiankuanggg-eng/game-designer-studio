/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as ops from "@/domain/operations";
import { createSampleProject } from "@/domain/sample";
import { toUnityExport, UNITY_SCHEMA } from "../unityExport";

/** Walks a value and reports anything Unity's JsonUtility can't deserialize into plain classes. */
function jsonUtilityProblems(v: unknown, path = "$"): string[] {
  if (v === null || v === undefined) return [`${path}: null/undefined`];
  if (Array.isArray(v)) {
    const out = v.flatMap((x, i) => (Array.isArray(x) ? [`${path}[${i}]: nested array`] : jsonUtilityProblems(x, `${path}[${i}]`)));
    const kinds = new Set(v.map((x) => typeof x));
    if (kinds.size > 1) out.push(`${path}: mixed element types`);
    return out;
  }
  if (typeof v === "object") return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => jsonUtilityProblems(x, `${path}.${k}`));
  if (typeof v === "number" && !Number.isFinite(v)) return [`${path}: non-finite number`];
  return [];
}

describe("Unity export", () => {
  const p = (() => {
    const r = ops.equipItem(createSampleProject(), "sample-char-swordsman", "sample-item-iron-vambraces");
    if (!r.ok) throw new Error();
    return r.value;
  })();
  const out = toUnityExport(p, "2026-01-01T00:00:00Z");

  it("is JsonUtility-compatible: top-level object, no nulls, nested arrays or unions", () => {
    expect(Array.isArray(out)).toBe(false);
    expect(jsonUtilityProblems(JSON.parse(JSON.stringify(out)))).toEqual([]);
    expect(out.schema).toBe(UNITY_SCHEMA);
  });

  it("includes effective stats (base + equipment) and flattens effects", () => {
    const sw = out.characters.find((c) => c.id === "sample-char-swordsman")!;
    expect(sw.baseStats.defense).toBe(35);
    expect(sw.effectiveStats.defense).toBe(50);
    expect(sw.characterClass).toBe("Swordsman");
    expect(out.skills.find((s) => s.id === "sample-skill-heartpiercer")!.effects).toEqual([{ type: "damage", multiplier: 3, amount: 0, duration: 0 }]);
    expect(out.encounters[0]!.waves).toHaveLength(5);
  });

  it("every exported field exists in the C# classes (docs/unity/GdsData.cs)", () => {
    const cs = readFileSync(new URL("../../../docs/unity/GdsData.cs", import.meta.url), "utf8");
    const fields = new Set<string>();
    const collect = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(collect);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (fields.add(k), collect(x));
    };
    collect(out);
    const missing = [...fields].filter((f) => !new RegExp(`public [\\w\\[\\]]+ ${f};`).test(cs));
    expect(missing).toEqual([]);
  });
});
