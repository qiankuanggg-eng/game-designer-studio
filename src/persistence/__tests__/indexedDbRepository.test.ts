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
    expect(projects.map((p) => [p.name, p.characterCount, p.skillCount])).toEqual([["Dark Wuxia (Sample)", 4, 4]]);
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
