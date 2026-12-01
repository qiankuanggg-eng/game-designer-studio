# Game Designer Studio — project conventions

*Design. Simulate. Balance.* A local-first, desktop-first workbench for game numeric design and combat balancing.
UI language: **English**. Status reports to the product owner: **Chinese**.

## Hard boundaries
- No login, no server, no telemetry, no personal data collection, no paid services.
- Never modify files outside this repo. Small, feature-sized commits. The public repo is github.com/qiankuanggg-eng/game-designer-studio (owner-approved 2026-11-28); push only when the product owner asks — never on your own initiative.
- Ask the product owner before anything involving payment, public release, destructive operations, or private data.
- Never fabricate metrics, test results, user research, asset licenses or release status. If a command was not run, say so.
- Every visible control must work. Unbuilt modules show as **Planned** (disabled + explanation), never as fake UI.

## Stack
React 19 + TypeScript 7 (strict) + Vite 8 · Tailwind CSS 4 (`@tailwindcss/vite`) + shadcn/ui (`radix-nova` style, Radix base, initialised with the shadcn CLI per its Vite guide) + Lucide · Recharts 3 · Zustand 5 · IndexedDB (native API behind `ProjectRepository`) · Vitest 5 + fake-indexeddb · Playwright 1.63 + axe-core.
Exact versions are pinned (`.npmrc` save-exact) and `package-lock.json` is committed.

## Commands
| Command | What it does |
|---|---|
| `npm install` | Install pinned deps |
| `npm run dev` | Dev server (http://localhost:5173) |
| `npm run typecheck` | `tsc -b` (app + node configs) |
| `npm test` | Vitest unit/store tests |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve `dist/` (http://localhost:4173) |
| `npm run e2e` | Builds, serves on :4173, runs Playwright (Chromium) incl. axe scans. First time on a new machine: `npx playwright install chromium` |
| `npx tsx scripts/matrix.ts` · `encounter.ts` · `case-study.ts` | Real-engine reports for the sample (the case study's numbers come from the last one) |

## Architecture
```
src/domain/       Pure TS model (schema v3): types, validation, migrations v0→v3, schema parse, io, operations, versions/diff, stats, sample
src/engine/       Pure TS: battle (team engine), prng, damage, resolve (effective stats), duel, encounter, analysis (Wilson), hints,
                  export (CSV/JSON), unityExport, jobs (chunked), sim.worker + client (Web Worker), run records
src/persistence/  ProjectRepository (projects, activity, runs, snapshots); IndexedDB DB v2 + in-memory; debounced autosaver
src/store/        Zustand vanilla store (createAppStore(repo)); React binding in context.tsx
src/app/          App root (lazy views), AppShell, hash router (#/view/id), save status, import/export
src/features/     workspace · dashboard · characters · skills · equipment · combat · encounters · economy · analytics · versions · settings · sim (shared results/compare)
src/components/   ui/ = shadcn primitives (local edits: DESIGN_SYSTEM.md) · common/ = fields, DataTable, dialogs, states
e2e/              Playwright critical paths + axe WCAG scans
scripts/          Real-engine reports (tsx)
docs/             ROADMAP (decisions, verification log), PRODUCT_SPEC, DESIGN_SYSTEM, COMBAT_ENGINE, CASE_STUDY, RELEASE, unity/
```

### Rules of the domain layer
- Operations never mutate input; they return a new `Project` with `updatedAt` bumped, or a `Result` error.
- **Two validation tiers:** `schema.ts` blocks import on structural errors; `validation.ts` reports value issues without blocking saves (designers may be mid-edit).
- Deleting a referenced skill requires an explicit `{ removeReferences: true }` — the UI passes it only after the user confirms.
- New effect kinds = new member of the `Effect` union + cases in `validateEffect`, `parseEffect`, `toEngineSkill`, the battle loop and the Skill inspector (the `never` guards point at them), plus an `ENGINE_VERSION` bump. No migration needed for additive kinds.
- Every project edit goes through the store's `mutate(fn, { label, key? })`: the label feeds Undo/Redo, and the key coalesces typing in one field.
- Changing the persisted shape = bump `CURRENT_SCHEMA_VERSION`, append a migration, add a fixture test. Never edit a shipped migration.
- Changing battle rules in a way that can change results = bump `ENGINE_VERSION`, update docs/COMBAT_ENGINE.md, add a test.
- Every displayed rate carries n and a Wilson interval; hints compare only against designer-set targets.
- A cancelled simulation is stored with `isComplete: false` and must be labelled incomplete wherever it's shown.
- Views selecting derived lists from the store must memoise (`useMemo`) — never filter inside a Zustand selector.
- **UI text is bilingual (English / 简体中文).** Wrap every visible string in `t("English text", { params })` from `@/i18n` and add the Chinese to `src/i18n/zh.ts` (a missing key fails `tsc`). Use whole-sentence templates with `{placeholders}`, never concatenated fragments. Module-level constants stay English and are rendered with `tx()`. Domain/engine code returns `msg()` descriptors, not translated strings. Never translate stored project data.

## Design tokens
bg `#111318` · surface `#1B1E26` · accent `#8B5CF6` · text `#F1F2F5` · muted `#9297A5` · 8px spacing grid.
WCAG AA contrast, visible focus rings, full keyboard operation, never convey state by color alone.
Every live view needs: empty, loading, error, save-status states, and delete confirmation.
Use theme tokens, not raw colours: `text-brand-text` for accent text, `text-placeholder` for muted text on filled controls, `bg-primary` for filled buttons, `border-brand`/`ring` for emphasis. Run `npm run e2e` — axe fails the build on WCAG A/AA violations in the scanned views.
