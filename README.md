# Game Designer Studio

**Design. Simulate. Balance.** A local-first workbench for game numeric design and combat balancing. You define characters, skills, gear and encounters, run thousands of seeded simulations, and see what changed, with confidence intervals and an explanation for every hint.

![Dashboard](docs/screenshots/final/02-dashboard.png)

> Runs entirely in your browser. No account, no server, no tracking. Projects live in IndexedDB; export JSON to back them up.

## What it does

| Area | What you can do |
|---|---|
| **Data** | Characters, skills (effects as a discriminated union), items, encounters. Inline validation, search, filter, sort, duplicate. Deleting something that is referenced shows exactly what uses it and asks first. |
| **Combat Lab** | 1v1 batches of 100 / 1,000 / 10,000 battles in a Web Worker, with progress and cancel. A cancelled run is clearly labelled *incomplete*. A master seed makes every run reproducible, and any single battle can be replayed with its full event log. |
| **Rules** | Per project: *subtractive* `max(1, ATK×m − DEF)` or *ratio* `max(1, ATK×m×K/(K+DEF))`, plus battle-time and event caps. The engine rules are documented in [COMBAT_ENGINE.md](docs/COMBAT_ENGINE.md). |
| **Analytics** | Win and draw rates (denominator = completed battles) with **Wilson 95% intervals**, duration and damage distributions, and DPS. Balance hints compare only against **targets you set** (50% is never assumed) and name the evidence they're based on. CSV / JSON export. |
| **Versions** | Immutable snapshots (characters + skills + rules + engine version), a field-level diff, and **A/B on the same seed**. Overlapping intervals are flagged "difference may not be significant". |
| **Encounters** | A hero fights consecutive waves, roguelite-style, with HP carrying over and healing between waves. You get a difficulty curve with intervals and can replay any run wave by wave. |
| **Equipment & Economy** | Items add stacking stat modifiers. Waves pay gold (sources), items cost gold (sinks). "How many runs to afford X?" is answered from simulated gold-per-run. |
| **Unity export** *(preview)* | JsonUtility-compatible JSON plus matching C# classes ([docs/unity/GdsData.cs](docs/unity/GdsData.cs)). The C# side has not been tested inside Unity yet. |

## Case study

[**Guardian beats Assassin too hard → tune → A/B verify**](docs/CASE_STUDY.md). Two one-number fixes both hit the 55–70% target (59.9% and 60.7%), and both break other matchups: one flips Swordsman vs Guardian from 0% to 100%, the other makes the encounter unbeatable through a shared skill. The case study walks through the numbers, the cliff behind them, and what to try next. Every number is reproducible with `npx tsx scripts/case-study.ts`.

## Demo

[`docs/media/demo-walkthrough.mp4`](docs/media/demo-walkthrough.mp4) is a 45-second screen recording of the real app: sample project → Combat Lab (10,000 battles) → Analytics target and hint → Versions A/B → Encounters → Economy. No narration.

| | |
|---|---|
| ![Combat Lab](docs/screenshots/final/05-combat-lab.png) | ![Analytics](docs/screenshots/final/06-analytics.png) |
| ![Versions A/B](docs/screenshots/final/07-versions-ab.png) | ![Encounters](docs/screenshots/final/09-encounters.png) |

More screenshots are in [`docs/screenshots/final/`](docs/screenshots/final).

## Quick start

Requires Node.js 22+.

```bash
npm install
npm run dev          # http://localhost:5173
```

Open the Workspace and choose **Open sample project** (Dark Wuxia, editable demo data).

| Command | |
|---|---|
| `npm run typecheck` | TypeScript (strict) |
| `npm test` | Vitest: domain, engine, statistics, persistence, store |
| `npm run build` | Production build to `dist/`. Relative paths, so any static host or sub-path works |
| `npm run e2e` | Playwright + axe WCAG scans. First time: `npx playwright install chromium` |
| `npx tsx scripts/matrix.ts` | Round-robin win-rate matrix for the sample roster |
| `npx tsx scripts/encounter.ts` | Sample encounter, with and without each item |
| `npx tsx scripts/case-study.ts` | Regenerates every number in the case study |

## Architecture

```
src/domain/       Pure TS model: types (schema v3), validation, migrations v0→v3, import/export, operations, versions/diff
src/engine/       Pure TS engine: team battle sim, mulberry32 seeds, duel + encounter batches, statistics, hints, exports, Worker
src/persistence/  Repository interface; IndexedDB (native API) and in-memory implementations; debounced autosave
src/store/        Zustand store = thin layer over domain operations, the repository and simulation jobs
src/features/     Workspace · Dashboard · Characters · Skills · Equipment · Combat Lab · Encounters · Economy · Analytics · Versions · Settings
e2e/              Playwright critical paths + axe accessibility scans (with real data)
```

React 19 · TypeScript 7 (strict) · Vite 8 · Tailwind CSS 4 · shadcn/ui (Radix) · Lucide · Recharts · Zustand · Vitest · Playwright. All dependency versions are pinned and the lockfile is committed.

**Design principles:** no fabricated numbers; every rate shows its n and interval; balance hints never assume a target; every visible control works; keyboard-only operation and WCAG AA contrast, checked by axe in the Playwright e2e suite.

## Documentation

- [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) — scope, users, workflows
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — tokens, contrast, chart palette, components
- [docs/COMBAT_ENGINE.md](docs/COMBAT_ENGINE.md) — battle rules, randomness, statistics
- [docs/CASE_STUDY.md](docs/CASE_STUDY.md) — a real balance investigation
- [docs/ROADMAP.md](docs/ROADMAP.md) — milestones, decisions, verification log, known issues
- [docs/RELEASE.md](docs/RELEASE.md) — how to publish a demo (not done yet; needs owner approval)

## Status

Milestones M1–M4 are implemented and tested. M5 materials (README, case study, screenshots, demo recording, Unity export preview) are prepared. **Nothing has been published**: no public repository and no hosted demo yet. See [docs/RELEASE.md](docs/RELEASE.md).

No license has been chosen yet. Until one is added, all rights are reserved by the author.
