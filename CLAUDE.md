# Game Designer Studio — project conventions

*Design. Simulate. Balance.* A local-first, desktop-first workbench for game numeric design and combat balancing.
UI language: **English**. Status reports to the product owner: **Chinese**.

## Hard boundaries
- No login, no server, no telemetry, no personal data collection, no paid services.
- Never modify files outside this repo; never push to a remote. Small, feature-sized local commits.
- Ask the product owner before anything involving payment, public release, destructive operations, or private data.
- Never fabricate metrics, test results, user research, asset licenses or release status. If a command was not run, say so.
- Every visible control must work. Unbuilt modules show as **Planned** (disabled + explanation), never as fake UI.

## Stack
React 19 + TypeScript 7 (strict) + Vite 8 · Tailwind CSS 4 (`@tailwindcss/vite`) + shadcn/ui (`radix-nova` style, Radix base, initialised with the shadcn CLI per its Vite guide) + Lucide · Zustand 5 · IndexedDB (native API behind `ProjectRepository`) · Vitest 5 + fake-indexeddb · Playwright 1.63 + axe-core.
Exact versions are pinned (`.npmrc` save-exact) and `package-lock.json` is committed. Recharts is not installed yet (no chart needs it in M1; add in M3).

## Commands
| Command | What it does |
|---|---|
| `npm install` | Install pinned deps |
| `npm run dev` | Dev server (http://localhost:5173) |
| `npm run typecheck` | `tsc -b` (app + node configs) |
| `npm test` | Vitest unit/store tests |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve `dist/` (http://localhost:4173) |
| `npm run e2e` | Builds, serves on :4173, runs Playwright (Chromium). First time on a new machine: `npx playwright install chromium` |

## Architecture
```
src/domain/     Pure TS. No React, no storage, no DOM APIs except crypto.randomUUID. 100% unit-testable.
  types.ts        Entities, Effect discriminated union, reserved M2/M3 types
  defaults.ts     Factories + DEFAULT_RULES
  validation.ts   Value-level issues (non-blocking, shown inline, counted on Dashboard)
  migrations.ts   schemaVersion detection + ordered migration chain (v0 → v1)
  schema.ts       Structural parse of untrusted JSON (blocking): types, refs, duplicate IDs
  io.ts           Export/import JSON, import planning (new vs conflict), clone-with-new-IDs
  operations.ts   Immutable CRUD / duplicate / assign / reorder / delete-with-refs / query
  stats.ts        Dashboard metrics, derived only
  sample.ts       Built-in Dark Wuxia demo project (fixed IDs)
src/persistence/ ProjectRepository interface, memory + native IndexedDB implementations, debounced autosaver
src/store/      Zustand vanilla store (createAppStore(repo)) = thin wrapper over domain/operations + persistence; React binding in context.tsx
src/app/        App root, AppShell (top bar, sidebar), hash router (#/view/id), save status, import/export
src/features/   workspace · dashboard · characters · skills · settings (each view: empty / loading / error states)
src/components/ ui/ = shadcn primitives (generated; small local edits noted in ROADMAP D-16) · common/ = fields, DataTable, dialogs, states
src/engine/     (M2) Pure TS combat engine, runs in a Web Worker
e2e/            Playwright critical paths + axe WCAG scans
```

### Rules of the domain layer
- Operations never mutate input; they return a new `Project` with `updatedAt` bumped, or a `Result` error.
- **Two validation tiers:** `schema.ts` blocks import on structural errors; `validation.ts` reports value issues without blocking saves (designers may be mid-edit).
- Deleting a referenced skill requires an explicit `{ removeReferences: true }` — the UI passes it only after the user confirms.
- New effect kinds = new member of the `Effect` union + a `case` in `validateEffect` and `parseEffect` (the `never` guard enforces this). No migration needed for additive kinds.
- Changing the persisted shape = bump `CURRENT_SCHEMA_VERSION`, append a migration, add a fixture test. Never edit a shipped migration.

## Design tokens
bg `#111318` · surface `#1B1E26` · accent `#8B5CF6` · text `#F1F2F5` · muted `#9297A5` · 8px spacing grid.
WCAG AA contrast, visible focus rings, full keyboard operation, never convey state by color alone.
Every live view needs: empty, loading, error, save-status states, and delete confirmation.
Use theme tokens, not raw colours: `text-brand-text` for accent text, `text-placeholder` for muted text on filled controls, `bg-primary` for filled buttons, `border-brand`/`ring` for emphasis. Run `npm run e2e` — axe fails the build on WCAG A/AA violations in the scanned views.
