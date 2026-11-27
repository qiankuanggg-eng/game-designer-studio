# Design system

Dark-only, desktop-first professional workbench. It is built on Tailwind CSS 4 + shadcn/ui (`radix-nova`). Tokens live in `src/index.css`. Contrast ratios below were measured with the WCAG relative-luminance formula, and axe re-checks them in the e2e runs.

## Colour tokens

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--background` | `#111318` | App background | — |
| `--card` / surface | `#1B1E26` | Panels, inspector, cards | — |
| `--foreground` | `#F1F2F5` | Body text | 16.6:1 on bg, 14.9:1 on surface |
| `--muted-foreground` | `#9297A5` | Secondary text | 6.36:1 on bg, 5.71:1 on surface |
| `--placeholder` | `#B5BAC6` | Muted text on filled controls (`#313541`) | 6.30:1 (5.01:1 on hover) |
| `--brand` | `#8B5CF6` | Focus rings, borders, icons, large text only | 4.39:1 on bg — **not for body text** |
| `--brand-text` | `#A78BFA` | Accent-coloured text and links | 6.83:1 on bg |
| `--primary` | `#7C3AED` | Filled primary buttons (white label) | 5.70:1 |
| `--input` | `#646B7F` | Control borders | 3.14:1 on surface (non-text ≥ 3:1) |
| `--destructive` | `#F87171` | Errors, destructive actions | 6.02:1 on surface |
| `--success` / `--warning` | `#4ADE80` / `#FBBF24` | Status (always with an icon and text) | ≥ 9.5:1 on surface |

## Chart palette

Validated with the dataviz palette validator against the `#1B1E26` surface: lightness band, chroma floor, CVD separation, normal-vision floor and contrast all pass.

| Slot | Value | Meaning |
|---|---|---|
| `--chart-1` | `#8B5CF6` | Side A / single series |
| `--chart-2` | `#E76624` | Side B |
| `--chart-3` | `#00A888` | Draws |
| `--chart-grid` | `#2E3240` | Hairline gridlines |

Chart rules:

- Bars are at most 24 px wide with a 4 px rounded data end.
- Stacked segments have 2 px surface gaps.
- No dual axes.
- Single-series charts have no legend box; multi-part figures always have a text legend.
- Every chart has a table view or an exact-value table next to it.
- Text never uses the series colour.

## Spacing & type

- 8 px grid (Tailwind spacing scale).
- Geist Variable. Body text 14 px, captions and meta text 12 px.
- Tabular numerals for every number in tables.

## Layout

- Top bar (56 px): logo, project switcher, demo badge, save status, Import/Export, Run simulation.
- Left nav: 232 px.
- Centre: a table or editor.
- Right inspector: 360 px (320 px under 1280 px wide).
- Supported widths: desktop and tablet landscape (≥ 1024 px). Below that, tables scroll horizontally.

## Components & patterns

| Pattern | Rule |
|---|---|
| Fields | Label above, hint or error below. Errors show an icon and text, with `aria-invalid` and `aria-describedby`. Number fields keep a local draft, so partial input like "0." is allowed. |
| Tables | Semantic `<table>` with `aria-sort` headers. The first cell is a real button. ArrowUp/ArrowDown move the selection. The Issues column shows an icon and a count. |
| States | Every live view has an empty state (with a next action), a loading state, an error state (error boundary per view), save status, and a confirmation for destructive actions. |
| Destructive confirm | AlertDialog with Cancel focused by default. Lists the references that will be affected. |
| Save status | Text plus icon ("Saved", "Saving…", "Save failed" + Retry), announced via `role="status"`. |
| Incomplete data | A cancelled run shows a warning banner with "completed of requested" wherever it appears. |
| Focus | 2 px `--ring` outline with 2 px offset on every focusable element. Skip link to main content. |
| Motion | Respects `prefers-reduced-motion`. |

## Local edits to generated shadcn files

- Outline button gets `text-foreground`.
- Input, Textarea and Select placeholders use `text-placeholder`.
- The Toaster is fixed to dark (no `next-themes`).
