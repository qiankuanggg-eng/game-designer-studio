# Roadmap — Game Designer Studio

Status legend: ✅ done & verified · 🟡 partial · ⏳ not started · ⛔ blocked

## M1 — Data & editing (current)

| # | Deliverable | Status | Acceptance criteria |
|---|---|---|---|
| 1 | Repo init, CLAUDE.md, ROADMAP | ✅ | Local git history, no remote |
| 2 | Versioned schema v1 + migration chain | ✅ | `schemaVersion` envelope; v0→v1 migration; runner rejects newer/missing/broken steps (tested) |
| 3 | Domain model: Project / Character / Skill / Effect union / CombatRules; reserved SimulationConfig, SimulationResult, VersionSnapshot | ✅ | strict `tsc` passes |
| 4 | Validation (inline value issues) | ✅ | hp & attackInterval > 0, probabilities in [0,1], cooldown ≥ 0, finite numbers, crit multiplier ≥ 1, integer level/maxEvents, duplicate/dangling skill refs |
| 5 | CRUD, duplicate, search, filter, sort (pure functions) | ✅ | Immutable; tested |
| 6 | Referenced-skill deletion | ✅ (logic) / ⛔ (dialog) | Lists referencing characters; deletion refused unless `removeReferences` confirmed |
| 7 | JSON import/export | ✅ (logic) / ⛔ (UI) | Round-trip identical; readable errors; conflict → user chooses Replace / Import as copy / Cancel |
| 8 | Dark Wuxia sample project + reset | ✅ (data) / ⛔ (UI) | Fixed IDs; validates with 0 issues |
| 9 | Dashboard metrics | ✅ (logic) / ⛔ (UI) | All derived from data |
| 10 | Zustand store + IndexedDB autosave (debounced) + Saved/Saving/Error | 🟡 repository + autosave ✅ / Zustand store ⛔ | Reload restores everything (repository verified across a real page reload in Chromium; see D-15) |
| 11 | App shell: nav, table + Inspector, Project Settings, Planned modules, a11y, empty/loading/error states | ⛔ | Keyboard-only usable; AA contrast; states present in every live view |
| 12 | Playwright path: open sample → new character → bind skill → reload → data persists | ⛔ | Passes in CI-like local run |

Items 10 (store part), 11 and 12 are blocked by **D-01**.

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
| D-01 | **Initial session could not install packages** (no registry access). Built only the framework-free domain layer with the preinstalled TypeScript 6.0.3. Did not substitute another UI stack. | Substituting packages would violate the agreed stack and cause rework. Domain code is stack-independent and fully reusable. |
| D-02 | Tests are written against the Vitest API. In the blocked session they were executed via a temporary, out-of-repo shim (esbuild + `node:test`); they must be re-run with real Vitest once installed. | Real execution of the test logic now, without committing a fake test framework. |
| D-03 | No `package.json` dependencies pinned except `typescript`. | Can't verify versions or produce a lockfile offline; pinning unverified versions would be guessing. |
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
| D-15 | The native IndexedDB repository was exercised in real Chromium 158 (preinstalled Playwright browser) with a temporary out-of-repo harness: write → page reload → read back identical, activity cap/order, delete. The harness is not committed; a proper Vitest + fake-indexeddb test and the Playwright e2e path replace it once deps install. | Real runtime check now without committing ad-hoc tooling. |
| D-12 | Muted text `#9297A5`: 6.36:1 on bg, 5.71:1 on surface — passes AA. | Measured with the WCAG relative-luminance formula. |

## TODO
- [ ] Install deps (Vite, React types, Tailwind 4 + `@tailwindcss/vite`, shadcn/ui init, lucide-react, recharts, zustand, idb, vitest, fake-indexeddb, @playwright/test) and commit lockfile.
- [ ] Re-run domain tests with real Vitest; delete nothing from tests.
- [ ] Zustand store wrapping domain/operations + repository + autosaver; app shell, all M1 views, Playwright path (items 10–12).
- [x] Recent-activity log storage (separate IndexedDB store, capped at 50). UI pending.
- [ ] Add Vitest + fake-indexeddb test for `indexedDbRepository` (replaces D-15 harness).
- [ ] Product-owner review: D-10 value rules, D-11 accent variants.
