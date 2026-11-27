# Product spec — Game Designer Studio

## Who it's for

Game designers and indie developers who balance numbers (stats, skills, gear, encounter difficulty) and want evidence instead of spreadsheet guesswork. It also serves as a portfolio piece: a professional workbench, not a single calculator.

## Principles

1. **No fabricated numbers.** Every metric is computed from project data or a stored simulation run. Rates always show n and a 95% interval.
2. **No assumed targets.** Balance hints only compare against targets the designer set (project default or per matchup). 50% is not treated as optimal.
3. **Reproducible.** Explicit master seeds, a deterministic engine, frozen run inputs, and immutable versions.
4. **Local-first.** No login, server or telemetry. Data stays in the browser; JSON export/import moves it.
5. **Every visible control works.** Unbuilt features are not shown as fake UI.
6. **Accessible.** Keyboard-only operation, WCAG AA contrast, and state never conveyed by colour alone.

## Core workflows

| # | Workflow | Where |
|---|---|---|
| 1 | Create or open a project, or start from the editable sample | Workspace |
| 2 | Define characters (stats, ordered skills, equipment), skills (cooldown, effects) and items | Characters · Skills · Equipment |
| 3 | Choose the damage formula and battle caps | Project Settings |
| 4 | Simulate a matchup (100 / 1k / 10k battles, seed), replay any battle | Combat Lab |
| 5 | Read rates with intervals and distributions, set a target, get explainable hints, export CSV/JSON | Analytics |
| 6 | Save a version, change numbers, diff, A/B on the same seed | Versions |
| 7 | Build a wave encounter, simulate runs, read the difficulty curve, replay a run | Encounters |
| 8 | See gold sources vs item costs and runs-to-afford | Economy |
| 9 | Move data: project JSON export/import (with conflict handling), Unity JSON | Top bar · Settings |

## Data model (schema v3)

Project → rules, balance targets, characters, skills, items, encounters. Effects are a discriminated union (M1–M4: `damage`). Characters reference skills (in priority order) and items. Encounters reference a hero and per-wave enemies. Version snapshots are stored separately and are immutable. Simulation runs are stored separately with frozen inputs. Migrations v0 → v1 → v2 → v3 run on import and on read.

## Out of scope (first version)

Accounts, cloud sync, collaboration, payments, mobile phone layouts. Collaboration is listed as optional in V3 and would need a server, which conflicts with the local-first principle; it is not planned without an explicit decision.

## Success criteria

- A designer can go from "this matchup feels off" to a same-seed A/B with intervals and a side-effect check in a few minutes (see CASE_STUDY.md).
- All critical paths are covered by e2e tests, and axe reports no WCAG A/AA violations in the scanned views.
