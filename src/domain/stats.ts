import { validateProject, type ProjectIssue } from "./validation";
import type { Project, Skill } from "./types";

/** Dashboard metrics — every number is derived from project data, nothing is stored. */
export interface ProjectStats {
  characterCount: number;
  skillCount: number;
  itemCount: number;
  encounterCount: number;
  unusedSkills: Skill[];
  charactersWithoutSkills: number;
  issueCount: number;
  issues: ProjectIssue[];
  classes: { name: string; count: number }[];
}

export function computeProjectStats(project: Project): ProjectStats {
  const used = new Set(project.characters.flatMap((c) => c.skillIds));
  const issues = validateProject(project);
  const classCounts = new Map<string, number>();
  for (const c of project.characters) {
    const key = c.class.trim() || "Unassigned";
    classCounts.set(key, (classCounts.get(key) ?? 0) + 1);
  }
  return {
    characterCount: project.characters.length,
    skillCount: project.skills.length,
    itemCount: project.items.length,
    encounterCount: project.encounters.length,
    unusedSkills: project.skills.filter((s) => !used.has(s.id)),
    charactersWithoutSkills: project.characters.filter((c) => c.skillIds.length === 0).length,
    issueCount: issues.length,
    issues,
    classes: [...classCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
