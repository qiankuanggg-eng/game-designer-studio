import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { exportProjectJson } from "@/domain/io";
import { createSampleProject, SAMPLE_PROJECT_ID } from "@/domain/sample";
import { createIndexedDbRepository } from "@/persistence/indexedDbRepository";
import { createMemoryRepository } from "@/persistence/memoryRepository";
import type { ProjectRepository } from "@/persistence/types";
import { createAppStore } from "../appStore";

function memLast() {
  let v: string | null = null;
  return { get: () => v, set: (id: string | null) => void (v = id) };
}

async function setup(repo: ProjectRepository = createMemoryRepository(), last = memLast()) {
  const store = createAppStore(repo, { autosaveDelayMs: 5, lastProject: last });
  await store.getState().init();
  return { store, repo, last, s: () => store.getState() };
}

function unwrap<T>(r: { ok: true; value: T } | { ok: false; errors: string[] }): T {
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.value;
}

describe("app store — project workspace", () => {
  it("starts ready and empty", async () => {
    const { s } = await setup();
    expect(s().status).toBe("ready");
    expect(s().projects).toEqual([]);
    expect(s().current).toBe(null);
  });

  it("creates, opens, renames and deletes projects, logging activity", async () => {
    const { s, repo } = await setup();
    const id = await s().createProject("Alpha", "first");
    expect(s().current?.name).toBe("Alpha");
    expect((await s().renameProject(id, { name: "Beta" })).ok).toBe(true);
    expect(s().current?.name).toBe("Beta");
    expect((await repo.getProject(id))?.project.name).toBe("Beta");
    expect((await s().renameProject(id, { name: "  " })).ok).toBe(false);

    await s().deleteProject(id);
    expect(s().current).toBe(null);
    expect(s().projects).toEqual([]);
    expect(await repo.getProject(id)).toBe(undefined);
    expect(s().activity.map((a) => a.kind)).toEqual(["projectDeleted", "projectRenamed", "projectOpened", "projectCreated"]);
  });

  it("opens the sample (creating it once) and resets it", async () => {
    const { s } = await setup();
    await s().openSample();
    await s().openSample();
    expect(s().projects.filter((p) => p.id === SAMPLE_PROJECT_ID)).toHaveLength(1);
    s().updateRules({ ratioK: 5 });
    await s().resetSample();
    expect(s().current?.rules.ratioK).toBe(100);
    await s().flushSave();
    expect(s().current?.characters).toHaveLength(4);
  });
});

describe("app store — entity CRUD with autosave", () => {
  it("adds, edits, duplicates and deletes characters and skills; autosaves", async () => {
    const { s, repo } = await setup();
    const pid = await s().createProject("P");
    const sid = unwrap(s().addSkill({ name: "Slash" }));
    const cid = unwrap(s().addCharacter({ name: "Hero" }));
    unwrap(s().assignSkill(cid, sid));
    unwrap(s().updateCharacter(cid, { hp: 1234 }));
    const copyId = unwrap(s().duplicateCharacter(cid));
    expect(s().save.status).toBe("pending");

    await s().flushSave();
    expect(s().save.status).toBe("saved");
    const saved = (await repo.getProject(pid))!.project;
    expect(saved.characters.map((c) => [c.name, c.hp, c.skillIds])).toEqual([
      ["Hero", 1234, [sid]],
      ["Hero (copy)", 1234, [sid]],
    ]);

    // Referenced skill: refused until confirmed, then removed from both characters.
    expect(s().deleteSkill(sid).ok).toBe(false);
    unwrap(s().deleteSkill(sid, { removeReferences: true }));
    expect(s().current!.characters.every((c) => c.skillIds.length === 0)).toBe(true);

    unwrap(s().deleteCharacter(copyId));
    await s().flushSave();
    expect((await repo.getProject(pid))!.project.characters).toHaveLength(1);
  });

  it("returns errors instead of throwing when nothing is open", async () => {
    const { s } = await setup();
    expect(s().addCharacter().ok).toBe(false);
  });

  it("reorders skill priority", async () => {
    const { s } = await setup();
    await s().openSample();
    unwrap(s().moveSkill("sample-char-assassin", 0, 1));
    expect(s().current!.characters.find((c) => c.id === "sample-char-assassin")!.skillIds).toEqual([
      "sample-skill-shadow-needle",
      "sample-skill-heartpiercer",
    ]);
  });
});

describe("app store — persistence across reload (IndexedDB)", () => {
  it("restores the last opened project with all edits after a reload", async () => {
    const factory = new IDBFactory();
    const last = memLast();
    const first = await setup(await createIndexedDbRepository(factory), last);
    await first.s().openSample();
    const cid = unwrap(first.s().addCharacter({ name: "Wanderer" }));
    unwrap(first.s().assignSkill(cid, "sample-skill-flowing-cut"));
    await first.s().flushSave();

    // "Reload": brand-new repository + store over the same database.
    const second = await setup(await createIndexedDbRepository(factory), last);
    const p = second.s().current!;
    expect(p.id).toBe(SAMPLE_PROJECT_ID);
    expect(p.characters.find((c) => c.name === "Wanderer")?.skillIds).toEqual(["sample-skill-flowing-cut"]);
    expect(second.s().activity.length > 0).toBe(true);
  });
});

describe("app store — import / export", () => {
  it("imports new projects, detects conflicts, and never overwrites without an explicit mode", async () => {
    const { s } = await setup();
    await s().openSample();
    unwrap(s().updateRules({ ratioK: 1 }));
    await s().flushSave();
    const exported = s().exportCurrent()!;
    expect(exported.fileName).toBe("dark-wuxia-sample.gds.json");

    // Same project ID → conflict; data untouched until commit.
    const fresh = exportProjectJson(createSampleProject());
    const check = s().checkImport(fresh);
    expect(check.kind).toBe("conflict");
    expect(s().current!.rules.ratioK).toBe(1);

    if (check.kind !== "conflict") throw new Error();
    const copyId = await s().commitImport(check.project, "copy");
    expect(s().projects).toHaveLength(2);
    expect(s().current!.id).toBe(copyId);

    await s().commitImport(check.project, "replace");
    expect(s().projects).toHaveLength(2);
    expect(s().current!.rules.ratioK).toBe(100);
  });

  it("reports invalid files", async () => {
    const { s } = await setup();
    const c = s().checkImport('{"schemaVersion":1,"app":"game-designer-studio","project":{}}');
    expect(c.kind).toBe("invalid");
    if (c.kind === "invalid") expect(c.errors.length > 0).toBe(true);
  });
});
