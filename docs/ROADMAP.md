# Roadmap — Game Designer Studio

Status legend: ✅ done & verified · 🟡 partial / prepared · ⏳ not started

## Overview

| Milestone | Status | Key evidence |
|---|---|---|
| M1 Data & editing | ✅ | CRUD, validation, migrations, autosave, import/export, sample, a11y (see M1 table below) |
| M2 Combat Lab | ✅ | Team engine + Worker; 29 engine/job tests; Combat Lab e2e (seed reproducibility, replay, cancel → incomplete) |
| M3 Analytics & Versions | ✅ | Wilson CI, hints, snapshots, diff, same-seed A/B, CSV/JSON; schema v2; e2e incl. axe with data |
| M4 Encounters → Equipment → Economy | ✅ | Schema v3; encounter engine; difficulty curve; effective stats; runs-to-afford; e2e incl. axe with data |
| M5 Portfolio | ✅ | README, full case study (problem → fix → verify), screenshots, captioned 57 s demo, Unity export preview, public GitHub repo. Hosted demo not set up yet. |
| Post-M5 | ✅ | Engine 1.1 (true damage, armor break), Hired Knife decoupled, undo/redo, diff display fix |

## Verification log (run in the build sandbox, 2026-11-28)

| Command | Result |
|---|---|
| `npm run typecheck` (`tsc -b`, strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes) | 0 errors |
| `npm test` (Vitest 5) | 16 files, **148 passed**, 0 failed |
| `npm run build` | OK. Initial JS 469 kB (149 kB gzip); largest lazy chunk 424 kB (Recharts + results); no Vite size warning |
| `npm run e2e` (Playwright 1.63, Chromium 158) | **16 passed** (critical path, referenced delete, keyboard, import/export, Combat Lab, M3, M4, undo/redo, axe on 11 routes, default and data-filled states) |
| Engine 1.1 compatibility | Full sample matrix and encounter reports **byte-identical** to 1.0.0 (diffed); pinned by a test |
| Sub-path static hosting check | `dist/` served from `/gds/`: sample, 1,000-battle run (Worker), no console errors |
| Performance | 10,000 duel battles in 0.86 s in the browser; 1,000 encounter runs in 0.34 s; 240,000 battles in about 7.3 s in Node |

**2026-12-01 — bilingual UI (D-42):** `tsc -b` 0 errors · `npm test` 17 files, **155 passed** · `npm run build` OK, initial JS 475 kB (152 kB gzip) + lazy `zh` chunk 46 kB · `npm run e2e` **17 passed**, including a Chinese-UI spec (switch, Chinese sample, translated validation, 100-battle run, reload persistence, switch back leaves data unchanged) with axe scans of three views in Chinese. Every view was also screenshotted in Chinese and its visible text scanned for leftover English.

Not verified: manual screen-reader pass (NVDA/VoiceOver); browsers other than Chromium; Unity import of the C# classes; real users.

## M1 — Data & editing ✅
| # | Deliverable | Status | Acceptance criteria |
|---|---|---|---|
| 1 | Repo init, CLAUDE.md, ROADMAP | ✅ | Local git history, no remote |
| 2 | Versioned schema v1 + migration chain | ✅ | `schemaVersion` envelope; v0→v1 migration; runner rejects newer/missing/broken steps (unit-tested) |
| 3 | Domain model incl. Effect union; reserved SimulationConfig / SimulationResult / VersionSnapshot | ✅ | strict `tsc -b` passes |
| 4 | Validation, shown inline next to fields | ✅ | Unit-tested; inline errors with icon + text, `aria-invalid` / `aria-describedby` |
| 5 | CRUD, duplicate, search, filter, sort | ✅ | Unit + store tests; Characters (search, class filter, 9 sortable columns) and Skills (search, used/unused filter, sortable) |
| 6 | Referenced-skill deletion | ✅ | Dialog lists referencing characters + priority; "Remove from characters & delete" or Cancel (e2e) |
| 7 | JSON import/export | ✅ | Round-trip identical (unit); invalid → readable errors; same ID → Replace / Import as copy / Cancel; Cancel changes nothing (e2e) |
| 8 | Dark Wuxia sample + reset (confirm) | ✅ | "Demo data · editable" badge in top bar, workspace and dashboard |
| 9 | Dashboard | ✅ | Characters, skills, unused skills, characters without skills, validation issues (linked to the entity), class distribution, rules summary — all derived |
| 10 | Store + IndexedDB autosave + Saved/Saving/Error | ✅ | 600 ms debounce; reload restores last project, view and selection (store test + e2e) |
| 11 | App shell, Planned modules, a11y, states | ✅ | axe: 0 WCAG 2.1 A/AA violations on 5 views; keyboard e2e (skip link, row arrows); tablet landscape 1024×768 checked by screenshot |
| 12 | Playwright path: open sample → new character → bind skill → reload → persists | ✅ | Passes (also checks priority order and HP survive reload) |

## M2 — Combat Lab ✅

- Pure-TS engine (`src/engine`), event-driven, team-based (D-22); rules in [COMBAT_ENGINE.md](COMBAT_ENGINE.md).
- Skills replace basic attacks by priority when ready; `skillsReadyAtStart` is configurable; fixed same-tick resolution; mutual kill = draw; time and event caps = draw with a reason.
- Master seed + mulberry32; per-battle derived seeds; single-battle replay with event log.
- 100 / 1,000 / 10,000 battles in a Web Worker with progress and cancel. Cancelled runs are stored and labelled **incomplete** everywhere.
- Tests: damage floor, both formulas, crit 0/1, canCrit=false, cooldowns, priority, simultaneous actions, seed reproducibility, replay = batch, caps, draws, invalid input, chunking, cancellation.

## M3 — Analytics & Versions ✅

- Analytics: outcome bar, rate table (k / n, Wilson 95%), duration/damage histograms with table views, DPS, draw reasons, replay, on-page metric definitions, CSV + JSON export.
- Balance targets (schema v2): project default + per-matchup, all unset by default; explainable hints with "Based on: …".
- Versions: immutable snapshots, field-level diff, same-seed A/B with an overlap → "may not be significant" message, engine-version and matchup mismatch warnings.
- Tests: denominators, Wilson reference values, overlap logic, hints, snapshot immutability (frozen + repository refuses overwrite), diff, CSV/JSON.

## M4 — Extension modules ✅

1. **Encounters**: hero vs consecutive waves; HP carries over; heal between waves; a loss or draw ends the run; per-wave clear-given-reached and survival with Wilson intervals; run replay wave by wave.
2. **Equipment**: items with flat stacking modifiers; equip/unequip in the inspector; effective stats shown and used by every simulation; invalid gear refused.
3. **Economy**: wave rewards (sources) vs item costs (sinks); expected gold per wave; expected runs to afford; share of single runs that afford an item.
- Effect types: `damage`, plus `trueDamage` and `armorBreak` since engine 1.1 (added after the case study showed they were needed).

## M5 — Portfolio 🟡

- ✅ README with screenshots, quick start and architecture.
- ✅ Real case study ([CASE_STUDY.md](CASE_STUDY.md)) from `scripts/case-study.ts` (raw output committed).
- ✅ Screenshots: `docs/screenshots/m1/` (M1 record), `docs/screenshots/final/` (14 views incl. tablet).
- ✅ Demo recording `docs/media/demo-walkthrough.mp4` (57 s, real app, burned-in English captions; EN/ZH `.vtt` files). No voice narration: there's no TTS in the build environment, and captions read better than a robotic voice.
- ✅ Unity export preview (D-35).
- ✅ Public repo github.com/qiankuanggg-eng/game-designer-studio (owner-approved 2026-11-28), MIT license, GitHub Pages workflow (live at qiankuanggg-eng.github.io/game-designer-studio once Pages is enabled).
- ⏳ Optional collaboration (D-36).

---

## Sample design — Dark Wuxia (measured)

Duel archetypes, all level 10. Numbers below are **real engine results** (`npx tsx scripts/matrix.ts`, 10,000 battles per pairing, seed 20261127). Row win % vs column (draw %):

**Subtractive** (the sample's setting):

| | Swordsman | Bandit | Assassin | Guardian |
|---|---|---|---|---|
| Swordsman | — | 40.7% | 84.6% (0.2) | 0.0% |
| Bandit | 59.3% | — | 16.3% (7.2) | 100.0% |
| Assassin | 15.4% (0.2) | 76.5% (7.2) | — | 0.0% |
| Guardian | 100.0% | 0.0% | 100.0% | — |

The intended counter cycle exists (Bandit → Guardian → Assassin → Bandit), but several matchups are **100/0**: flat defense creates cliffs. This is the problem the case study investigates.

**Ratio** (K = 100): Assassin wins against everyone (95.7% / 94.7% / 100%), and Guardian loses every matchup. With only damage effects, ratio defense scales every attacker equally, so the counters disappear.

My earlier back-of-envelope estimate (M1) predicted a mild cycle; the real engine showed it is far more extreme. The estimate is superseded.

**Encounter "Ambush on the Mountain Road"** (hero Swordsman, heal 30%, 10,000 runs, `npx tsx scripts/encounter.ts`):

| Loadout | Full clear | Mean gold/run |
|---|---|---|
| No gear | 0.0% (waves 1–3: 100%, wave 4: 96.8%, boss: 0%) | 103.6 |
| Iron Vambraces (+15 DEF, 120g) | 32.8% | 134.5 |
| Tempered Blade (+10 ATK, +5% crit, 200g) | 2.4% | 106.8 |
| Thousand-Year Ginseng (+250 HP, 300g) | 3.5% | 108.1 |

The cheapest item is by far the strongest answer to the boss: an economy and balance finding the tool surfaces on its own.

---

## Decisions

| ID | Decision | Reason |
|---|---|---|
| D-01 | *(Resolved)* The first part of the session had no registry access, so the framework-free domain layer was built first with the preinstalled TypeScript. Network access was enabled later in the same session and the agreed stack was installed — no substitute stack was used. | Substituting packages would violate the agreed stack and cause rework. Domain code is stack-independent and fully reusable. |
| D-02 | *(Resolved)* Tests were first run through a temporary out-of-repo shim; they now run on real Vitest 5 with identical results. | Real execution of the test logic now, without committing a fake test framework. |
| D-03 | *(Resolved)* All dependencies pinned exactly; lockfile committed. | |
| D-04 | Added `Project.isSample: boolean`. | Lets the UI label demo data and offer "Reset sample" without name heuristics. |
| D-05 | Rules include `ratioK` (named field) rather than a nested formula object. | Simple to edit; both formulas share the same rules object. |
| D-06 | IDs from `crypto.randomUUID()` instead of nanoid. | Zero runtime deps; available in browsers, workers and Node ≥ 19. |
| D-07 | Two validation tiers: structural (blocks import) vs value issues (non-blocking, counted on Dashboard). | Designers must be able to save half-finished numbers; corrupted files must not load. |
| D-08 | Import with an existing project ID → user chooses Replace (confirm) / Import as copy (fresh IDs, remapped refs) / Cancel. Never silently overwrites. | Spec: don't overwrite without confirmation. |
| D-09 | Default rules for new projects: `ratio`, K=100, maxBattleTime 300s, maxEvents 10,000. Sample project uses `subtractive` (see Sample design). | Ratio avoids the defense cliff; the sample shows why the toggle matters. |
| D-10 | Value rules beyond spec: crit multiplier ≥ 1, level integer ≥ 1, attack/defense ≥ 0, damage multiplier ≥ 0, at least one effect per skill, maxEvents integer. | Prevent nonsensical inputs; open to product-owner review. |
| D-11 | **Accent contrast:** `#8B5CF6` is 4.39:1 on bg and 3.94:1 on surface (below AA 4.5:1 for body text); white on it is 4.23:1. Proposal: keep `#8B5CF6` for borders, focus rings, icons and large text (≥ 3:1 OK); use `#A78BFA` for accent text (6.83 / 6.12:1) and `#7C3AED` for filled primary buttons with white text (5.70:1). | Spec requires WCAG AA. Needs designer sign-off. |
| D-13 | IndexedDB via the **native API** (`src/persistence/indexedDbRepository.ts`), not `idb`/Dexie. Store layout version (`DB_VERSION`) is separate from document `schemaVersion`; documents are migrated on read and corrupted records are listed as `failed` instead of crashing the Workspace. | No registry access; the spec allows idb/Dexie but doesn't require them. Behind a `ProjectRepository` interface, so swapping to `idb` later touches one file. |
| D-14 | Autosave status model: `saved` / `pending` / `saving` / `error`; UI shows "Saved", "Saving…" (pending+saving) and "Save failed" + Retry, always with text and icon. 600 ms debounce, latest value wins, writes never overlap, failed value kept for retry, `flush()` on project switch / page hide. Recent activity is a separate store capped at 50 entries. | Spec: debounced autosave with visible state; no silent data loss. |
| D-15 | *(Superseded)* The temporary Chromium harness was replaced by `indexedDbRepository.test.ts` (fake-indexeddb) and the committed Playwright reload test. | |
| D-16 | **Accent proposal applied** (D-11 had no objection): primary buttons `#7C3AED`, accent text `#A78BFA`, `#8B5CF6` for focus rings/borders/icons. Added `--placeholder #B5BAC6` because axe measured muted text on filled controls (`bg-input/30` → `#313541`) at 4.19:1; now 6.30:1 (5.01:1 on hover). Local edits to generated shadcn files: outline button gets `text-foreground`; Input/Textarea/Select placeholders use `text-placeholder`; Toaster drops `next-themes` (always dark). | WCAG AA, measured by axe in Chromium. |
| D-17 | Hash router (`#/view/selectedId`) instead of a routing library. | Static hosting, no server; reload keeps view + selection; ~50 lines. |
| D-18 | Skill priority: up/down buttons (keyboard, announced via live region) plus native drag-and-drop for mouse users. | Spec allows either; buttons are the accessible path. |
| D-19 | Last opened project ID kept in `localStorage` (UI preference only; projects live in IndexedDB). | Lets a reload reopen the same project. |
| D-20 | Kept the native IndexedDB repository (D-13) instead of switching to `idb` now that installs work. | It is tested (fake-indexeddb + real Chromium e2e); swapping is a one-file change if needed. |
| D-21 | shadcn base = Radix (`-b radix`, preset `nova`). | Mature, accessible primitives (focus trap, roving focus) suit a keyboard-heavy workbench. |
| D-12 | Muted text `#9297A5`: 6.36:1 on bg, 5.71:1 on surface — passes AA. | Measured with the WCAG relative-luminance formula. |
| D-22 | **Engine is team-based** (N vs M) from M2; a 1v1 duel is the one-vs-one case. | M4 encounters reuse the same, already-tested battle rules instead of a second engine. |
| D-23 | Times are **integer milliseconds**; the first action happens at t = attackInterval; each action draws exactly one random number; same-millisecond actions resolve as one tick with damage applied together (see COMBAT_ENGINE.md). | Deterministic and order-independent: processing order never decides who survives. |
| D-24 | Seeds: mulberry32 + a splitmix-style `deriveSeed(master, index)`; encounter wave seeds = `deriveSeed(runSeed, wave)`. | Any battle, run or wave can be replayed alone. |
| D-25 | Runs store **frozen inputs** (resolved combatants + rules) and per-battle arrays in IndexedDB (DB v2 `runs` store); deleting a project cascades to its runs and snapshots. | Replays and comparisons stay exact after edits; no orphaned data. |
| D-26 | Rates use completed battles as the denominator, with Wilson 95% intervals. "Not significant" means the intervals overlap (conservative), and the UI says so. | Spec M3; easy to explain on the page. |
| D-27 | Balance targets (schema v2) are all **unset by default**; matchup targets override the project default; hints are decisive only when the whole interval is past a boundary, otherwise "inconclusive". | Spec: don't assume 50%; hints must be explainable. |
| D-28 | Snapshots are deep-frozen in memory, written with IndexedDB `add()` (an existing ID is refused), and have no update path; they can be deleted. | Immutability enforced in three places; deleting keeps the user in control of storage. |
| D-29 | Schema v3: items with flat additive modifiers and a gold cost, `character.equipmentIds`, encounters with waves (enemy IDs, may repeat; gold reward) and heal-between-waves. Effective stats are validated; invalid gear is refused, not clamped. | One real workflow each for M4 (Encounters → Equipment → Economy), as the spec orders. |
| D-30 | Deleting a character removes it from waves and clears it as hero (a visible validation issue), and the confirmation lists affected encounters. Deleting an equipped item works like deleting a referenced skill (list, confirm, unequip). | Same "show references, then confirm" rule everywhere. |
| D-31 | **Sample roster extended** with 3 `Enemy`-class characters (Thug, Hired Knife, Bodyguard) and one 5-wave encounter, tuned with the real engine. Duel archetypes unchanged. | With duel characters as wave enemies, the encounter measured 0% full clear even with gear (unplayable), and the first enemy draft measured 100%. |
| D-32 | Chart palette A `#8B5CF6` / B `#E76624` / draws `#00A888`, validated (all checks pass) on `#1B1E26`; every chart has a text legend or table. | dataviz method; never colour alone. |
| D-33 | Views are code-split with `React.lazy`; initial JS 464 kB (148 kB gzip), Recharts loads with the simulation views. | M1 known issue (bundle > 500 kB) resolved. |
| D-34 | Build uses `base: "./"` + hash routing. Tested from a sub-path (`/gds/`), including the Worker. | Any static host (e.g. GitHub Pages) works without configuration. |
| D-35 | Unity export (V3 preview): JsonUtility-shaped JSON + C# classes. Tests check the JsonUtility constraints and that every exported field exists in the C# file. **The C# was not compiled** (no C# toolchain in the build environment). | Delivered as a preview; honest about what's verified. |
| D-36 | Collaboration (V3, optional) **not implemented**. | It needs a server/accounts, which conflicts with the first-version constraints; needs an explicit owner decision. |
| D-37 | Public GitHub repo created by the owner and pushed (owner instruction, 2026-11-28). **MIT license** (owner's choice). GitHub Pages deployed via Actions on every push to `main` (tests + build gate the deploy). | Owner approved publishing and chose the license. |
| D-38 | **Engine 1.1**: `trueDamage` (ignores defense, floor 1) and `armorBreak` (flat DEF reduction for a duration, applied end of tick, refresh-not-stack per skill, different skills add, DEF ≥ 0). Crits multiply damage only. | The case study showed the subtractive cliff can't be tuned away with existing levers; damage-only results are unchanged (pinned). |
| D-39 | Hired Knife got its own skill (Back-Alley Needle, identical numbers). | Shared content silently coupled Assassin tuning to encounter difficulty (case study §3); results verified identical. |
| D-40 | The sample still ships in the case study's "problem" state; the fix is documented and test-pinned rather than applied. | Lets anyone replay the investigation in the app. |
| D-41 | Undo/redo: whole-project history in the store (100 steps), labelled steps, same-field edits within 1 s coalesce, cleared on project switch, not persisted across reloads. Shortcuts are ignored inside text fields (native text undo). Runs and snapshots are separate records, not part of undo. | Simple and correct with immutable project updates; avoids fighting the browser's text undo. |
| D-42 | Interface language: English / Simplified Chinese, no i18n dependency. English source text is the key (`src/i18n/zh.ts` holds Chinese; its key type makes a missing translation a compile error). The Chinese dictionary is a lazy chunk (46 kB, 18 kB gzip) loaded before first render only when needed, so English users download nothing extra. First visit follows the browser language; the choice is kept in `localStorage`. Switching remounts the view tree (store, route, open project and runs are unaffected). Validation issues and balance hints carry message descriptors, rendered in the current language; their English `message` stays for tests/exports. **Saved data is never translated**: the sample project is created in the language active at that moment (same IDs and numbers in both languages, test-pinned); undo labels are fixed in the language active when the edit was made; import errors and engine identifiers in exports stay English. CJK falls back to system fonts (no font files shipped). | One codebase, no runtime fetch, translations checked by the type system and by a placeholder-consistency test. Translating stored data would silently change user content. |

## Known issues / limits

- Manual screen-reader testing not done; axe covers automated WCAG A/AA checks on the scanned views (default and data-filled states; open dialogs only partly).
- Tested only in Chromium.
- Below ~1024 px wide, tables scroll horizontally; phones are out of scope.
- Undo history is not kept across page reloads.
- One simulation at a time. Navigating away keeps it running, but its progress shows only on Combat Lab / Encounters / Versions.
- "Open sample project" followed by immediate navigation sends you to the Dashboard when opening finishes.
- Encounter target selection is "first living enemy"; there is no AoE or targeting AI yet.
- Unity C# classes are untested in Unity (D-35). The demo video has captions but no voice narration.
- Storage is per browser profile; clearing site data deletes projects — export JSON to back up.
- Chinese translation was written and checked by the developer tooling only — no native-speaker review or user testing yet. Schema-level import errors, CSV/JSON export headers and engine reason codes remain English.

## TODO

- [ ] Owner decisions: D-10 value rules, D-16 colours.
- [ ] More effect types as needed (DoT, buffs, dodge, neili resource).
- [ ] Manual NVDA/VoiceOver pass; Firefox/Safari checks.
- [ ] Verify GdsData.cs in Unity.
