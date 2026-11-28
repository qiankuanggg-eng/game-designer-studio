import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createProject } from "../../domain/defaults";
import { deleteSkill, updateRules } from "../../domain/operations";
import { createSampleProject } from "../../domain/sample";
import { createIndexedDbRepository, DB_NAME } from "../indexedDbRepository";

describe("IndexedDB repository", () => {
  it("persists across repository instances (simulated reload)", async () => {
    const factory = new IDBFactory();
    const first = await createIndexedDbRepository(factory);
    const edited = deleteSkill(updateRules(createSampleProject(), { ratioK: 77 }), "sample-skill-shadow-needle", {
      removeReferences: true,
    });
    if (!edited.ok) throw new Error();
    await first.putProject(edited.value);

    const second = await createIndexedDbRepository(factory);
    const { projects, failed } = await second.listProjects();
    expect(failed).toEqual([]);
    expect(projects.map((p) => [p.name, p.characterCount, p.skillCount])).toEqual([["Dark Wuxia (Sample)", 7, 5]]);
    expect((await second.getProject(edited.value.id))?.project).toEqual(edited.value);
  });

  it("updates in place, deletes, and returns undefined for missing", async () => {
    const repo = await createIndexedDbRepository(new IDBFactory());
    const p = createProject({ name: "P" });
    await repo.putProject(p);
    await repo.putProject({ ...p, name: "Renamed" });
    expect((await repo.listProjects()).projects.map((x) => x.name)).toEqual(["Renamed"]);
    await repo.deleteProject(p.id);
    expect(await repo.getProject(p.id)).toBe(undefined);
  });

  it("reports corrupted and migrates legacy raw records", async () => {
    const factory = new IDBFactory();
    await createIndexedDbRepository(factory); // creates stores
    await new Promise<void>((resolve, reject) => {
      const req = factory.open(DB_NAME);
      req.onsuccess = () => {
        const tx = req.result.transaction("projects", "readwrite");
        tx.objectStore("projects").put({ schemaVersion: 1, app: "game-designer-studio", project: { id: "bad" } });
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
    const repo = await createIndexedDbRepository(factory);
    const { projects, failed } = await repo.listProjects();
    expect(projects).toEqual([]);
    expect(failed.map((f) => f.id)).toEqual(["bad"]);
    await expect(repo.getProject("bad")).rejects.toThrow(/corrupted/);
  });

  it("caps activity at 50, newest first", async () => {
    const repo = await createIndexedDbRepository(new IDBFactory());
    for (let i = 0; i < 55; i++)
      await repo.addActivity({ at: `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`, kind: "projectOpened", projectId: "p", projectName: "P" });
    const list = await repo.listActivity();
    expect(list).toHaveLength(50);
    expect(list[0]!.at).toBe("2026-01-01T00:00:54Z");
    expect(list.at(-1)!.at).toBe("2026-01-01T00:00:05Z");
  });
});

describe("IndexedDB repository — runs & snapshots (DB v2)", () => {
  const snap = (id: string, projectId: string) => ({
    id,
    projectId,
    label: "v1",
    createdAt: new Date().toISOString(),
    engineVersion: "1.0.0",
    rules: createSampleProject().rules,
    characters: [],
    skills: [],
  });

  it("refuses to overwrite a snapshot (immutable)", async () => {
    const repo = await createIndexedDbRepository(new IDBFactory());
    await repo.addSnapshot(snap("s1", "p1"));
    await expect(repo.addSnapshot({ ...snap("s1", "p1"), label: "tampered" })).rejects.toBeTruthy();
    expect((await repo.listSnapshots("p1")).map((s) => s.label)).toEqual(["v1"]);
  });

  it("deleting a project deletes its runs and snapshots only", async () => {
    const repo = await createIndexedDbRepository(new IDBFactory());
    const a = createProject({ name: "A" });
    const b = createProject({ name: "B" });
    await repo.putProject(a);
    await repo.putProject(b);
    await repo.addSnapshot(snap("sa", a.id));
    await repo.addSnapshot(snap("sb", b.id));
    const run = (id: string, projectId: string) =>
      ({ id, projectId, kind: "duel", createdAt: new Date().toISOString() }) as unknown as Parameters<typeof repo.putRun>[0];
    await repo.putRun(run("ra", a.id));
    await repo.putRun(run("rb", b.id));
    await repo.deleteProject(a.id);
    expect(await repo.listRuns(a.id)).toEqual([]);
    expect(await repo.listSnapshots(a.id)).toEqual([]);
    expect((await repo.listRuns(b.id)).map((r) => r.id)).toEqual(["rb"]);
    expect((await repo.listSnapshots(b.id)).map((s) => s.id)).toEqual(["sb"]);
  });

  it("upgrades a v1 database in place, keeping projects", async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve) => {
      const req = factory.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("projects", { keyPath: "project.id" });
        req.result.createObjectStore("activity", { autoIncrement: true }).createIndex("at", "at");
      };
      req.onsuccess = () => {
        const tx = req.result.transaction("projects", "readwrite");
        tx.objectStore("projects").put({ schemaVersion: 1, app: "game-designer-studio", project: createSampleProject() });
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
      };
    });
    const repo = await createIndexedDbRepository(factory);
    expect((await repo.listProjects()).projects).toHaveLength(1);
    expect(await repo.listRuns("sample-dark-wuxia")).toEqual([]);
  });
});
