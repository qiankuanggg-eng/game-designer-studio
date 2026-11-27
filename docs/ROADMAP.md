# Roadmap — Game Designer Studio

Status legend: ✅ done & verified · 🟡 partial · ⏳ not started · ⛔ blocked

## M1 — Data & editing (current)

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

**Verification (2026-11-27, run in the build sandbox):** `npm run typecheck` 0 errors · `npm test` 68 passed, 1 todo · `npm run build` OK (JS 508 kB / 156 kB gzip) · `npm run e2e` 9/9 passed, two consecutive runs.

### M1 known issues / limits
- JS bundle is 508 kB (Vite warns above 500 kB). Code-split per view in M2 when the engine/worker lands.
- axe scans default view states only; open dialogs/menus were not scanned. Radix primitives handle focus trapping, but a manual screen-reader pass (NVDA/VoiceOver) has not been done.
- Below ~1024 px wide the table area scrolls horizontally; phones are out of scope.
- No undo/redo. Destructive actions are confirmed instead.
- Inline name edits in Project Settings allow an empty name (shown as an error) while typing; Workspace rename refuses empty names.
- If you click "Open sample project" and immediately navigate elsewhere, you are taken to the Dashboard when it finishes opening.
- Storage is per browser profile. Clearing site data deletes projects — export JSON to back up.

## M2 — Combat Lab (engine)
- Standalone pure-TS engine (`src/engine`, no React), event-driven time, 1v1.
- Rules: basic attack every `attackInterval`; when a skill is off cooldown it **replaces** the next basic attack, chosen by priority order; skills ready at t=0 by default (configurable `skillsReadyAtStart`).
- Same-timestamp resolution: fixed, documented order (proposal: process by time, then attacker before defender, then by event sequence number; damage from both actions applies before the death check → simultaneous death = **draw**).
- Damage per `Project.rules`: subtractive `max(1, atk×m − def)` / ratio `max(1, atk×m×K/(K+def))`; crit (if `canCrit`) × `critMultiplier`; basic attack multiplier = 1.
- Exceeding `maxBattleTime` or `maxEvents` → draw with recorded reason.
- Explicit master seed, deterministic PRNG (mulberry32), per-battle seed derived from master seed + index → any battle replayable alone.
- 100 / 1,000 / 10,000 battles in a Web Worker with progress and cancel; cancelled runs are flagged **incomplete** and never shown as complete.
- Tests: damage floor, both formulas, crit at 0 and 1, cooldowns, simultaneous actions, seed reproducibility, termination caps, draws, invalid input.
- Docs: COMBAT_ENGINE.md.

## M3 — Analytics & Versions
- A/B win rate, draw rate (denominator = completed battles), mean duration, damage, DPS, distributions, single-battle event log; metric definitions explained on-page.
- Wilson 95% CI + sample size + seed on win/draw rates; overlapping intervals → "difference may not be significant".
- Immutable version snapshots (characters + skills + rules + engine version); A/B between versions with a diff view.
- Configurable balance targets (no default "50% is optimal"); every rule-based hint names the metric it is based on.
- JSON / CSV export. Tests: denominators, CI math, snapshot immutability.

## M4 — Extension modules
1. **Encounters** first: multi-enemy / consecutive waves / difficulty curve — one real roguelite closed loop.
2. Equipment stat stacking. 3. Economy (sources/sinks). One real workflow each before widening.
- New Effect kinds as needed (status effects, neili resource).

## M5 — Portfolio release
Online demo, README, demo video, screenshots, a real case study (e.g. "Guardian beats Assassin too hard → tune → A/B verify"). V3: Unity export sample, optional collaboration. **Any public release needs product-owner approval.**

---

## Sample design — Dark Wuxia
All four are level 10. Intended counter cycle **under the subtractive formula** (the sample project's setting):

```
Bandit ──beats──▶ Guardian ──beats──▶ Assassin ──beats──▶ Bandit
                   Swordsman: generalist, no hard counter
```
- **Bandit** (HP 820, ATK 100, DEF 10, 1.3s, Reckless Cleave ×2.8 / 5s): few huge hits punch through flat defense.
- **Guardian** (HP 1300, ATK 46, DEF 70, 1.5s, Iron Mountain ×2.4 / 8s, can't crit): flat 70 DEF nearly erases light hits.
- **Assassin** (HP 800, ATK 54, DEF 20, 0.6s, 35% crit ×2.0; Heartpiercer ×3.0 / 10s, Shadow Needle ×1.4 / 3s): crit-heavy flurries shred low DEF.
- **Swordsman** (HP 1050, ATK 66, DEF 35, 1.0s, 10% crit ×1.6, Flowing River Cut ×1.8 / 4s): baseline.

**Why it's interesting for M2/M3:** with only damage effects, the **ratio** formula scales every attacker's damage against a defender by the same factor, so matchups collapse into a near-transitive power ranking (no cycle). Flat subtraction is what creates the counters. Toggling the formula is therefore a ready-made experiment.

**Honesty note:** numbers were tuned with a back-of-envelope *expected-DPS / time-to-kill* estimate (no variance, no cooldown timing, no turn order) — **not** a simulation. Estimated TTK ratios (row vs column, < 1 = row kills first), subtractive: Bandit→Guardian 0.86, Guardian→Assassin 0.39, Assassin→Bandit 0.83. Guardian vs Assassin is likely too lopsided; that is a candidate for the M5 case study. M2 must verify with the real engine.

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

## TODO
- [ ] Product-owner review: D-10 value rules, D-16 colour tokens, sample numbers (Guardian vs Assassin likely too lopsided).
- [ ] M2 kickoff after M1 sign-off (see M2 above). Write COMBAT_ENGINE.md with the engine.
- [ ] PRODUCT_SPEC.md and DESIGN_SYSTEM.md when the relevant milestone closes (per agreement, not written in M1).
- [ ] Code-split views; scan dialogs with axe; manual screen-reader pass.
- [ ] v1 → v2 migration fixture when schema v2 ships (test `todo` placeholder exists).
