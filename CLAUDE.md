# Game Designer Studio — project conventions

*Design. Simulate. Balance.* A local-first, desktop-first workbench for game numeric design and combat balancing.
UI language: **English**. Status reports to the product owner: **Chinese**.

## Hard boundaries
- No login, no server, no telemetry, no personal data collection, no paid services.
- Never modify files outside this repo; never push to a remote. Small, feature-sized local commits.
- Ask the product owner before anything involving payment, public release, destructive operations, or private data.
- Never fabricate metrics, test results, user research, asset licenses or release status. If a command was not run, say so.
- Every visible control must work. Unbuilt modules show as **Planned** (disabled + explanation), never as fake UI.

## Stack (target)
React + TypeScript (strict) + Vite · Tailwind CSS + shadcn/ui (use the combination the current shadcn docs recommend — do not mix Tailwind major-version config styles) + Lucide · Recharts · Zustand · IndexedDB (`idb`) · Vitest · Playwright for critical paths. Lockfile committed; exact versions.

> **Status (2026-11-27):** the initial build environment had no package-registry access, so only the framework-free domain layer exists. See `docs/ROADMAP.md → Decisions D-01`.

## Commands
| Command | Status |
|---|---|
| `npm run typecheck` | `tsc -p tsconfig.json` — works today (domain only). Tests need `vitest` installed to typecheck. |
| `npm test` | `vitest run` — requires `npm i -D vitest` (not yet installed). |
| `npm run dev` / `build` / `e2e` | Not yet configured (pending Vite / Playwright install). |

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
src/store/      (planned) Zustand store = thin wrapper over domain/operations + persistence
src/engine/     (M2) Pure TS combat engine, runs in a Web Worker
src/features/   (planned) workspace, dashboard, characters, skills, settings
src/components/ (planned) shadcn/ui primitives + app shell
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
