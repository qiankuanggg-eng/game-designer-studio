import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { exportProjectJson } from "@/domain/io";
import { createSampleProject, SAMPLE_PROJECT_ID } from "@/domain/sample";
import { snapshotAsProject } from "@/domain/versions";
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
    expect(s().current?.characters).toHaveLength(7);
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

describe("app store — simulations", () => {
  it("validates requests before running", async () => {
    const { s } = await setup();
    await s().openSample();
    expect(s().startDuel({ aId: "sample-char-bandit", bId: "sample-char-bandit", battles: 100, masterSeed: 1, skillsReadyAtStart: true }).ok).toBe(false);
    unwrap(s().updateCharacter("sample-char-bandit", { hp: 0 }));
    const r = s().startDuel({ aId: "sample-char-bandit", bId: "sample-char-guardian", battles: 100, masterSeed: 1, skillsReadyAtStart: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/hp/);
  });

  it("runs, stores and reloads a complete run with frozen inputs", async () => {
    const repo = createMemoryRepository();
    const { s } = await setup(repo);
    await s().openSample();
    const started = s().startDuel({ aId: "sample-char-swordsman", bId: "sample-char-bandit", battles: 300, masterSeed: 9, skillsReadyAtStart: true });
    if (!started.ok) throw new Error(started.errors.join());
    expect(s().activeJob?.requested).toBe(300);
    const run = await started.value;
    expect(run.isComplete).toBe(true);
    expect(run.battles.outcome).toHaveLength(300);
    expect(s().activeJob).toBe(null);
    expect(s().runs[0]!.id).toBe(run.id);

    // Editing the project afterwards does not change the stored inputs.
    unwrap(s().updateCharacter("sample-char-swordsman", { attack: 1 }));
    const stored = (await repo.listRuns(SAMPLE_PROJECT_ID))[0]!;
    expect(stored.kind === "duel" && stored.inputs.a.attack).toBe(66);
  });

  it("cancel stores a partial run flagged incomplete", async () => {
    const { s } = await setup();
    await s().openSample();
    const started = s().startDuel({ aId: "sample-char-assassin", bId: "sample-char-guardian", battles: 10000, masterSeed: 1, skillsReadyAtStart: true });
    if (!started.ok) throw new Error();
    await new Promise((r) => setTimeout(r, 5));
    s().cancelJob();
    const run = await started.value;
    expect(run.isComplete).toBe(false);
    expect(run.completed < 10000).toBe(true);
    expect(run.battles.outcome).toHaveLength(run.completed);
  });
});

describe("app store — versions and balance targets", () => {
  it("snapshots are stored, survive reload, and A/B runs use the snapshot data", async () => {
    const factory = new IDBFactory();
    const last = memLast();
    const first = await setup(await createIndexedDbRepository(factory), last);
    await first.s().openSample();
    const snap = unwrap(await first.s().createSnapshot("Before nerf", "baseline"));
    unwrap(first.s().updateCharacter("sample-char-guardian", { defense: 40 }));
    await first.s().flushSave();

    const second = await setup(await createIndexedDbRepository(factory), last);
    expect(second.s().snapshots.map((x) => x.label)).toEqual(["Before nerf"]);
    const project = snapshotAsProject(second.s().current!, second.s().snapshots[0]!);
    const req = { aId: "sample-char-guardian", bId: "sample-char-assassin", battles: 200, masterSeed: 11, skillsReadyAtStart: true };
    const oldRun = await unwrap(second.s().startDuel({ ...req, source: { snapshotId: snap.id, label: snap.label, project } }));
    const newRun = await unwrap(second.s().startDuel(req));
    expect(oldRun.inputs.a.defense).toBe(70);
    expect(newRun.inputs.a.defense).toBe(40);
    expect(oldRun.source).toEqual({ type: "snapshot", snapshotId: snap.id, label: "Before nerf" });
  });

  it("matchup targets are set, cleared, and removed with their character", async () => {
    const { s } = await setup();
    await s().openSample();
    unwrap(s().setMatchupTarget("sample-char-bandit", "sample-char-guardian", { min: 0.6, max: 0.8 }, "designed counter"));
    unwrap(s().updateBalance({ winRate: { min: 0.4, max: 0.6 } }));
    expect(s().current!.balance.matchups).toHaveLength(1);
    unwrap(s().deleteCharacter("sample-char-guardian"));
    expect(s().current!.balance.matchups).toEqual([]);
    expect(s().current!.balance.winRate).toEqual({ min: 0.4, max: 0.6 });
  });
});

describe("app store — undo / redo", () => {
  it("undoes a referenced skill deletion, restoring the skill and every reference; redo deletes again", async () => {
    const { s } = await setup();
    await s().openSample();
    unwrap(s().deleteSkill("sample-skill-shadow-needle", { removeReferences: true }));
    expect(s().history.past.at(-1)!.label).toBe("Delete skill “Shadow Needle”");
    expect(s().undo()).toBe("Delete skill “Shadow Needle”");
    expect(s().current!.skills.some((x) => x.id === "sample-skill-shadow-needle")).toBe(true);
    expect(s().current!.characters.find((c) => c.id === "sample-char-assassin")!.skillIds).toEqual(["sample-skill-heartpiercer", "sample-skill-shadow-needle"]);
    expect(s().redo()).toBe("Delete skill “Shadow Needle”");
    expect(s().current!.skills.some((x) => x.id === "sample-skill-shadow-needle")).toBe(false);
  });

  it("coalesces rapid edits of the same field into one step, but not different fields", async () => {
    const { s } = await setup();
    await s().openSample();
    for (const hp of [1, 10, 100, 1000, 1234]) unwrap(s().updateCharacter("sample-char-bandit", { hp }));
    unwrap(s().updateCharacter("sample-char-bandit", { attack: 5 }));
    expect(s().history.past).toHaveLength(2);
    s().undo();
    expect(s().current!.characters.find((c) => c.id === "sample-char-bandit")!).toMatchObject({ hp: 1234, attack: 100 });
    s().undo();
    expect(s().current!.characters.find((c) => c.id === "sample-char-bandit")!.hp).toBe(820);
    expect(s().undo()).toBe(null);
  });

  it("a new edit after undo clears the redo stack; undo is autosaved", async () => {
    const repo = createMemoryRepository();
    const { s } = await setup(repo);
    await s().openSample();
    unwrap(s().updateRules({ ratioK: 5 }));
    s().undo();
    expect(s().history.future).toHaveLength(1);
    unwrap(s().updateRules({ maxEvents: 50 }));
    expect(s().history.future).toEqual([]);
    expect(s().redo()).toBe(null);
    await s().flushSave();
    const saved = (await repo.getProject(SAMPLE_PROJECT_ID))!.project.rules;
    expect([saved.ratioK, saved.maxEvents]).toEqual([100, 50]);
  });

  it("history is per project and capped", async () => {
    const { s } = await setup();
    await s().openSample();
    for (let i = 0; i < 120; i++) unwrap(s().addSkill({ name: `S${i}` }));
    expect(s().history.past).toHaveLength(100);
    const other = await s().createProject("Other");
    expect(s().current!.id).toBe(other);
    expect(s().history).toEqual({ past: [], future: [] });
  });
});
