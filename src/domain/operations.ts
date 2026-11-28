import { nowIso } from "./defaults";
import { createId } from "./ids";
import { fail, ok, type Result } from "./result";
import type { BalanceTargets, Character, CombatRules, Encounter, Id, Item, Project, Range, Skill, Wave } from "./types";

/**
 * Immutable project operations. Every function returns a new Project (with
 * `updatedAt` bumped) and never mutates its input. The Zustand store is a thin
 * wrapper around these, so all business rules are unit-testable without React.
 */

const touch = (p: Project, patch: Partial<Project>): Project => ({ ...p, ...patch, updatedAt: nowIso() });

export function updateProjectMeta(p: Project, patch: Partial<Pick<Project, "name" | "description">>): Project {
  return touch(p, patch);
}

export function updateRules(p: Project, patch: Partial<CombatRules>): Project {
  return touch(p, { rules: { ...p.rules, ...patch } });
}

export function updateBalance(p: Project, patch: Partial<Omit<BalanceTargets, "matchups">>): Project {
  return touch(p, { balance: { ...p.balance, ...patch } });
}

/** Sets (or with `null` clears) the win-rate target for an ordered A-vs-B matchup. */
export function setMatchupTarget(p: Project, aId: Id, bId: Id, winRate: Range | null, note = ""): Result<Project> {
  if (!p.characters.some((c) => c.id === aId) || !p.characters.some((c) => c.id === bId)) return fail("Character not found.");
  const rest = p.balance.matchups.filter((m) => !(m.aId === aId && m.bId === bId));
  return ok(touch(p, { balance: { ...p.balance, matchups: winRate ? [...rest, { aId, bId, winRate, note }] : rest } }));
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

export function addCharacter(p: Project, character: Character): Result<Project> {
  if (p.characters.some((c) => c.id === character.id)) return fail("A character with this ID already exists.");
  const known = new Set(p.skills.map((s) => s.id));
  const missing = character.skillIds.filter((id) => !known.has(id));
  if (missing.length) return fail(`Unknown skill IDs: ${missing.join(", ")}`);
  return ok(touch(p, { characters: [...p.characters, character] }));
}

export function updateCharacter(p: Project, id: Id, patch: Partial<Omit<Character, "id">>): Result<Project> {
  const idx = p.characters.findIndex((c) => c.id === id);
  if (idx < 0) return fail("Character not found.");
  if (patch.skillIds) {
    const known = new Set(p.skills.map((s) => s.id));
    const missing = patch.skillIds.filter((sid) => !known.has(sid));
    if (missing.length) return fail(`Unknown skill IDs: ${missing.join(", ")}`);
  }
  const characters = p.characters.slice();
  characters[idx] = { ...characters[idx]!, ...patch, id };
  return ok(touch(p, { characters }));
}

export function duplicateCharacter(p: Project, id: Id): Result<{ project: Project; newId: Id }> {
  const idx = p.characters.findIndex((c) => c.id === id);
  if (idx < 0) return fail("Character not found.");
  const src = p.characters[idx]!;
  const copy: Character = { ...src, id: createId(), name: `${src.name} (copy)`, skillIds: [...src.skillIds] };
  const characters = [...p.characters.slice(0, idx + 1), copy, ...p.characters.slice(idx + 1)];
  return ok({ project: touch(p, { characters }), newId: copy.id });
}

export function deleteCharacter(p: Project, id: Id): Result<Project> {
  if (!p.characters.some((c) => c.id === id)) return fail("Character not found.");
  return ok(
    touch(p, {
      characters: p.characters.filter((c) => c.id !== id),
      // Matchup targets that name the deleted character are removed with it,
      // as are its appearances as an encounter enemy. A deleted hero leaves the
      // encounter without a hero (a visible validation issue), not silently deleted.
      balance: { ...p.balance, matchups: p.balance.matchups.filter((m) => m.aId !== id && m.bId !== id) },
      encounters: p.encounters.map((e) =>
        e.heroId === id || e.waves.some((w) => w.enemyIds.includes(id))
          ? { ...e, heroId: e.heroId === id ? "" : e.heroId, waves: e.waves.map((w) => ({ ...w, enemyIds: w.enemyIds.filter((x) => x !== id) })) }
          : e,
      ),
    }),
  );
}

/** Encounters that use a character, for the delete confirmation. */
export function findCharacterEncounterRefs(p: Project, characterId: Id): { encounterId: Id; name: string; asHero: boolean; waves: number }[] {
  return p.encounters.flatMap((e) => {
    const waves = e.waves.filter((w) => w.enemyIds.includes(characterId)).length;
    const asHero = e.heroId === characterId;
    return asHero || waves ? [{ encounterId: e.id, name: e.name, asHero, waves }] : [];
  });
}

// ---------------------------------------------------------------------------
// Skill assignment & priority
// ---------------------------------------------------------------------------

export function assignSkill(p: Project, characterId: Id, skillId: Id): Result<Project> {
  const ch = p.characters.find((c) => c.id === characterId);
  if (!ch) return fail("Character not found.");
  if (!p.skills.some((s) => s.id === skillId)) return fail("Skill not found.");
  if (ch.skillIds.includes(skillId)) return fail("This skill is already assigned.");
  return updateCharacter(p, characterId, { skillIds: [...ch.skillIds, skillId] });
}

export function unassignSkill(p: Project, characterId: Id, skillId: Id): Result<Project> {
  const ch = p.characters.find((c) => c.id === characterId);
  if (!ch) return fail("Character not found.");
  return updateCharacter(p, characterId, { skillIds: ch.skillIds.filter((s) => s !== skillId) });
}

/** Moves a skill within a character's priority list (index 0 = cast first). */
export function moveSkill(p: Project, characterId: Id, from: number, to: number): Result<Project> {
  const ch = p.characters.find((c) => c.id === characterId);
  if (!ch) return fail("Character not found.");
  const n = ch.skillIds.length;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= n || to < 0 || to >= n)
    return fail("Priority index out of range.");
  if (from === to) return ok(p);
  const ids = ch.skillIds.slice();
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved!);
  return updateCharacter(p, characterId, { skillIds: ids });
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

export function addSkill(p: Project, skill: Skill): Result<Project> {
  if (p.skills.some((s) => s.id === skill.id)) return fail("A skill with this ID already exists.");
  return ok(touch(p, { skills: [...p.skills, skill] }));
}

export function updateSkill(p: Project, id: Id, patch: Partial<Omit<Skill, "id">>): Result<Project> {
  const idx = p.skills.findIndex((s) => s.id === id);
  if (idx < 0) return fail("Skill not found.");
  const skills = p.skills.slice();
  skills[idx] = { ...skills[idx]!, ...patch, id };
  return ok(touch(p, { skills }));
}

export function duplicateSkill(p: Project, id: Id): Result<{ project: Project; newId: Id }> {
  const idx = p.skills.findIndex((s) => s.id === id);
  if (idx < 0) return fail("Skill not found.");
  const src = p.skills[idx]!;
  const copy: Skill = { ...src, id: createId(), name: `${src.name} (copy)`, effects: src.effects.map((e) => ({ ...e })) };
  const skills = [...p.skills.slice(0, idx + 1), copy, ...p.skills.slice(idx + 1)];
  return ok({ project: touch(p, { skills }), newId: copy.id });
}

export interface SkillReference {
  characterId: Id;
  characterName: string;
  /** Position in that character's priority list. */
  priority: number;
}

export function findSkillReferences(p: Project, skillId: Id): SkillReference[] {
  const refs: SkillReference[] = [];
  for (const c of p.characters) {
    const i = c.skillIds.indexOf(skillId);
    if (i >= 0) refs.push({ characterId: c.id, characterName: c.name, priority: i });
  }
  return refs;
}

/**
 * Deletes a skill. If any character references it, the caller must pass
 * `{ removeReferences: true }` (the UI does so only after the user picks
 * "Remove from characters too"); otherwise the deletion is refused and the
 * project is unchanged.
 */
export function deleteSkill(p: Project, skillId: Id, opts: { removeReferences?: boolean } = {}): Result<Project> {
  if (!p.skills.some((s) => s.id === skillId)) return fail("Skill not found.");
  const refs = findSkillReferences(p, skillId);
  if (refs.length > 0 && !opts.removeReferences)
    return fail(`Skill is used by ${refs.map((r) => r.characterName).join(", ")}.`);
  return ok(
    touch(p, {
      skills: p.skills.filter((s) => s.id !== skillId),
      characters:
        refs.length === 0
          ? p.characters
          : p.characters.map((c) =>
              c.skillIds.includes(skillId) ? { ...c, skillIds: c.skillIds.filter((s) => s !== skillId) } : c,
            ),
    }),
  );
}

// ---------------------------------------------------------------------------
// Search / filter / sort (for table views)
// ---------------------------------------------------------------------------

export type SortDir = "asc" | "desc";

export type CharacterSortKey = "name" | "class" | "level" | "hp" | "attack" | "defense" | "attackInterval" | "critChance";
export interface CharacterQuery {
  search?: string;
  /** Exact class match; empty/undefined = all. */
  classFilter?: string;
  sortKey?: CharacterSortKey;
  sortDir?: SortDir;
}

export type SkillSortKey = "name" | "cooldown" | "multiplier" | "usedBy";
export interface SkillQuery {
  search?: string;
  usage?: "all" | "used" | "unused";
  sortKey?: SkillSortKey;
  sortDir?: SortDir;
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function compare(a: string | number, b: string | number): number {
  return typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
}

export function queryCharacters(characters: readonly Character[], q: CharacterQuery = {}): Character[] {
  const term = q.search?.trim().toLowerCase() ?? "";
  const key = q.sortKey ?? "name";
  const sign = q.sortDir === "desc" ? -1 : 1;
  return characters
    .filter(
      (c) =>
        (!term || c.name.toLowerCase().includes(term) || c.class.toLowerCase().includes(term) || c.notes.toLowerCase().includes(term)) &&
        (!q.classFilter || c.class === q.classFilter),
    )
    .sort((a, b) => sign * compare(a[key], b[key]) || collator.compare(a.name, b.name));
}

/** Sum of damage + true-damage multipliers — the table's sortable "Damage ×" column. */
export function totalDamageMultiplier(skill: Skill): number {
  return skill.effects.reduce((sum, e) => (e.type === "damage" || e.type === "trueDamage" ? sum + e.multiplier : sum), 0);
}

export function querySkills(p: Pick<Project, "skills" | "characters">, q: SkillQuery = {}): Skill[] {
  const term = q.search?.trim().toLowerCase() ?? "";
  const usedBy = new Map<Id, number>();
  for (const c of p.characters) for (const sid of c.skillIds) usedBy.set(sid, (usedBy.get(sid) ?? 0) + 1);
  const key = q.sortKey ?? "name";
  const sign = q.sortDir === "desc" ? -1 : 1;
  const value = (s: Skill): string | number =>
    key === "name" ? s.name : key === "cooldown" ? s.cooldown : key === "multiplier" ? totalDamageMultiplier(s) : usedBy.get(s.id) ?? 0;
  return p.skills
    .filter((s) => {
      if (term && !s.name.toLowerCase().includes(term) && !s.description.toLowerCase().includes(term)) return false;
      const n = usedBy.get(s.id) ?? 0;
      if (q.usage === "used" && n === 0) return false;
      if (q.usage === "unused" && n > 0) return false;
      return true;
    })
    .sort((a, b) => sign * compare(value(a), value(b)) || collator.compare(a.name, b.name));
}

export function distinctClasses(characters: readonly Character[]): string[] {
  return [...new Set(characters.map((c) => c.class).filter(Boolean))].sort(collator.compare);
}

// ---------------------------------------------------------------------------
// Items & equipment (schema v3)
// ---------------------------------------------------------------------------

export function addItem(p: Project, item: Item): Result<Project> {
  if (p.items.some((i) => i.id === item.id)) return fail("An item with this ID already exists.");
  return ok(touch(p, { items: [...p.items, item] }));
}

export function updateItem(p: Project, id: Id, patch: Partial<Omit<Item, "id">>): Result<Project> {
  const idx = p.items.findIndex((i) => i.id === id);
  if (idx < 0) return fail("Item not found.");
  const items = p.items.slice();
  items[idx] = { ...items[idx]!, ...patch, id };
  return ok(touch(p, { items }));
}

export function duplicateItem(p: Project, id: Id): Result<{ project: Project; newId: Id }> {
  const idx = p.items.findIndex((i) => i.id === id);
  if (idx < 0) return fail("Item not found.");
  const src = p.items[idx]!;
  const copy: Item = { ...src, id: createId(), name: `${src.name} (copy)`, mods: { ...src.mods } };
  return ok({ project: touch(p, { items: [...p.items.slice(0, idx + 1), copy, ...p.items.slice(idx + 1)] }), newId: copy.id });
}

export function findItemReferences(p: Project, itemId: Id): { characterId: Id; characterName: string }[] {
  return p.characters.filter((c) => c.equipmentIds.includes(itemId)).map((c) => ({ characterId: c.id, characterName: c.name }));
}

/** Same contract as deleteSkill: refused while equipped unless removeReferences is confirmed. */
export function deleteItem(p: Project, id: Id, opts: { removeReferences?: boolean } = {}): Result<Project> {
  if (!p.items.some((i) => i.id === id)) return fail("Item not found.");
  const refs = findItemReferences(p, id);
  if (refs.length && !opts.removeReferences) return fail(`Item is equipped by ${refs.map((r) => r.characterName).join(", ")}.`);
  return ok(
    touch(p, {
      items: p.items.filter((i) => i.id !== id),
      characters: p.characters.map((c) => (c.equipmentIds.includes(id) ? { ...c, equipmentIds: c.equipmentIds.filter((x) => x !== id) } : c)),
    }),
  );
}

export function equipItem(p: Project, characterId: Id, itemId: Id): Result<Project> {
  const c = p.characters.find((x) => x.id === characterId);
  if (!c) return fail("Character not found.");
  if (!p.items.some((i) => i.id === itemId)) return fail("Item not found.");
  if (c.equipmentIds.includes(itemId)) return fail("Already equipped.");
  return updateCharacter(p, characterId, { equipmentIds: [...c.equipmentIds, itemId] });
}

export function unequipItem(p: Project, characterId: Id, itemId: Id): Result<Project> {
  const c = p.characters.find((x) => x.id === characterId);
  if (!c) return fail("Character not found.");
  return updateCharacter(p, characterId, { equipmentIds: c.equipmentIds.filter((x) => x !== itemId) });
}

// ---------------------------------------------------------------------------
// Encounters (schema v3)
// ---------------------------------------------------------------------------

export function addEncounter(p: Project, e: Encounter): Result<Project> {
  if (p.encounters.some((x) => x.id === e.id)) return fail("An encounter with this ID already exists.");
  return ok(touch(p, { encounters: [...p.encounters, e] }));
}

export function updateEncounter(p: Project, id: Id, patch: Partial<Omit<Encounter, "id">>): Result<Project> {
  const idx = p.encounters.findIndex((e) => e.id === id);
  if (idx < 0) return fail("Encounter not found.");
  if (patch.heroId && !p.characters.some((c) => c.id === patch.heroId)) return fail("Hero not found.");
  if (patch.waves) {
    const known = new Set(p.characters.map((c) => c.id));
    const missing = patch.waves.flatMap((w) => w.enemyIds).filter((id) => !known.has(id));
    if (missing.length) return fail(`Unknown characters: ${missing.join(", ")}`);
  }
  const encounters = p.encounters.slice();
  encounters[idx] = { ...encounters[idx]!, ...patch, id };
  return ok(touch(p, { encounters }));
}

export function duplicateEncounter(p: Project, id: Id): Result<{ project: Project; newId: Id }> {
  const src = p.encounters.find((e) => e.id === id);
  if (!src) return fail("Encounter not found.");
  const copy: Encounter = { ...src, id: createId(), name: `${src.name} (copy)`, waves: src.waves.map((w) => ({ ...w, id: createId(), enemyIds: [...w.enemyIds] })) };
  return ok({ project: touch(p, { encounters: [...p.encounters, copy] }), newId: copy.id });
}

export function deleteEncounter(p: Project, id: Id): Result<Project> {
  if (!p.encounters.some((e) => e.id === id)) return fail("Encounter not found.");
  return ok(touch(p, { encounters: p.encounters.filter((e) => e.id !== id) }));
}

/** Helpers for editing waves through updateEncounter. */
export const waveOps = {
  add: (waves: Wave[], w: Wave) => [...waves, w],
  remove: (waves: Wave[], waveId: Id) => waves.filter((w) => w.id !== waveId),
  update: (waves: Wave[], waveId: Id, patch: Partial<Omit<Wave, "id">>) => waves.map((w) => (w.id === waveId ? { ...w, ...patch } : w)),
  move: (waves: Wave[], from: number, to: number) => {
    if (from < 0 || from >= waves.length || to < 0 || to >= waves.length) return waves;
    const out = waves.slice();
    const [m] = out.splice(from, 1);
    out.splice(to, 0, m!);
    return out;
  },
};
