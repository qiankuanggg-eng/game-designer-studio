import { describe, expect, it } from "vitest";
import { createProject } from "../../domain/defaults";
import { updateRules } from "../../domain/operations";
import { createSampleProject } from "../../domain/sample";
import { CURRENT_SCHEMA_VERSION } from "../../domain/migrations";
import { createMemoryRepository } from "../memoryRepository";

describe("memory repository (reference implementation of ProjectRepository)", () => {
  it("stores, lists newest-first, reloads identically, and deletes", async () => {
    const repo = createMemoryRepository();
    const a = { ...createProject({ name: "A" }), updatedAt: "2026-01-01T00:00:00.000Z" };
    const b = { ...createSampleProject(), updatedAt: "2026-02-01T00:00:00.000Z" };
    await repo.putProject(a);
    await repo.putProject(b);

    const { projects, failed } = await repo.listProjects();
    expect(failed).toEqual([]);
    expect(projects.map((p) => p.name)).toEqual(["Dark Wuxia (Sample)", "A"]);
    expect(projects[0]!.characterCount).toBe(7);

    const reloaded = await repo.getProject(b.id);
    expect(reloaded?.project).toEqual(b);

    await repo.deleteProject(a.id);
    expect((await repo.listProjects()).projects).toHaveLength(1);
    expect(await repo.getProject(a.id)).toBe(undefined);
  });

  it("overwrites on put (autosave) rather than duplicating", async () => {
    const repo = createMemoryRepository();
    const p = createProject({ name: "P" });
    await repo.putProject(p);
    await repo.putProject(updateRules(p, { ratioK: 42 }));
    expect((await repo.listProjects()).projects).toHaveLength(1);
    expect((await repo.getProject(p.id))?.project.rules.ratioK).toBe(42);
  });

  it("migrates legacy records on read and reports corrupted ones without crashing", async () => {
    const repo = createMemoryRepository({
      legacy: { id: "legacy", name: "Old", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", skills: [], characters: [] },
      broken: { schemaVersion: 1, app: "game-designer-studio", project: { id: "broken" } },
    });
    const { projects, failed } = await repo.listProjects();
    expect(projects.map((p) => p.id)).toEqual(["legacy"]);
    expect(failed.map((f) => f.id)).toEqual(["broken"]);
    expect((await repo.getProject("legacy"))?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it("keeps recent activity newest-first and capped", async () => {
    const repo = createMemoryRepository();
    for (let i = 0; i < 60; i++)
      await repo.addActivity({ at: `t${String(i).padStart(2, "0")}`, kind: "projectOpened", projectId: "p", projectName: "P" });
    const list = await repo.listActivity();
    expect(list).toHaveLength(50);
    expect(list[0]!.at).toBe("t59");
    expect(await repo.listActivity(3)).toHaveLength(3);
  });
});
