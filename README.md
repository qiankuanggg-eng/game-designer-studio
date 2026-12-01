# Game Designer Studio

Developed and maintained by @qiankuanggg-eng.

[![Deploy to GitHub Pages](https://github.com/qiankuanggg-eng/game-designer-studio/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/qiankuanggg-eng/game-designer-studio/actions/workflows/deploy-pages.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live demo:** https://qiankuanggg-eng.github.io/game-designer-studio/ — runs entirely in your browser; open the Workspace and choose **Open sample project**.

**Design. Simulate. Balance.** A local-first workbench for game numeric design and combat balancing. You define characters, skills, gear and encounters, run thousands of seeded simulations, and see what changed, with confidence intervals and an explanation for every hint.

![Dashboard](docs/screenshots/final/02-dashboard.png)

> Runs entirely in your browser. No account, no server, no tracking. Projects live in IndexedDB; export JSON to back them up.
>
> **English / 中文** — switch the interface language from the top bar (it follows your browser language on first visit). Switching never changes your saved data; the sample project is created in the language active at that moment. ([Chinese UI screenshot](docs/screenshots/final/zh-combat-lab.png))

## What it does

| Area | What you can do |
|---|---|
| **Data** | Characters, skills, items, encounters. Inline validation, search, filter, sort, duplicate. Deleting something that is referenced shows exactly what uses it and asks first. **Undo / redo** for every edit (Ctrl/⌘+Z, Ctrl/⌘+Shift+Z). |
| **Effects** | `damage`, `trueDamage` (ignores defense), `armorBreak` (temporarily lowers defense). Effects are a discriminated union, so new kinds don't need data migrations. |
| **Combat Lab** | 1v1 batches of 100 / 1,000 / 10,000 battles in a Web Worker, with progress and cancel. A cancelled run is clearly labelled *incomplete*. A master seed makes every run reproducible, and any single battle can be replayed with its full event log. |
| **Rules** | Per project: *subtractive* `max(1, ATK×m − DEF)` or *ratio* `max(1, ATK×m×K/(K+DEF))`, plus battle-time and event caps. The engine rules are documented in [COMBAT_ENGINE.md](docs/COMBAT_ENGINE.md). |
| **Analytics** | Win and draw rates (denominator = completed battles) with **Wilson 95% intervals**, duration and damage distributions, and DPS. Balance hints compare only against **targets you set** (50% is never assumed) and name the evidence they're based on. CSV / JSON export. |
| **Versions** | Immutable snapshots (characters + skills + rules + engine version), a field-level diff, and **A/B on the same seed**. Overlapping intervals are flagged "difference may not be significant". |
| **Encounters** | A hero fights consecutive waves, roguelite-style, with HP carrying over and healing between waves. You get a difficulty curve with intervals and can replay any run wave by wave. |
| **Equipment & Economy** | Items add stacking stat modifiers. Waves pay gold (sources), items cost gold (sinks). "How many runs to afford X?" is answered from simulated gold-per-run. |
| **Unity export** *(preview)* | JsonUtility-compatible JSON plus matching C# classes ([docs/unity/GdsData.cs](docs/unity/GdsData.cs)). The C# side has not been tested inside Unity yet. |

## Case study

[**Guardian beats Assassin too hard → problem, fix, verify**](docs/CASE_STUDY.md).

1. The obvious one-number fixes (lower defense, raise a multiplier) hit the 55–70% target, but each broke another matchup or the encounter, and both sit on a cliff.
2. Engine 1.1 added true damage. Splitting the Assassin's skills into 0.7× normal plus the rest as true damage brings Guardian vs Assassin from **100% to 68.6% [67.7–69.5%]**, with **exactly identical** results in every other designed matchup and the encounter. The A/B runs on the same seed.

Every number is reproducible with `npx tsx scripts/case-study.ts`.

## Demo

[`docs/media/demo-walkthrough.mp4`](docs/media/demo-walkthrough.mp4) is a 57-second screen recording of the real app with burned-in English captions: the problem → a matchup target → saving a version → the true-damage fix → undo/redo → same-seed A/B → Analytics "On target" → Encounters → Economy. Caption files: [English](docs/media/demo-walkthrough.en.vtt) · [中文](docs/media/demo-walkthrough.zh.vtt).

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

Milestones M1–M5 are implemented and tested, including engine 1.1 (true damage / armor break) and undo/redo. Every push to `main` runs the unit tests and the build in GitHub Actions and redeploys the live demo.

## License

[MIT](LICENSE) © 2026 Qiankuan Gu
