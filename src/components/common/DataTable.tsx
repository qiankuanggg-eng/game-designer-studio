import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { t, tx } from "@/i18n";

export type SortDir = "asc" | "desc";

export interface Column<T, K extends string> {
  id: string;
  label: string;
  /** If set, the header is a sort button. */
  sortKey?: K;
  align?: "left" | "right";
  className?: string;
  render: (row: T) => ReactNode;
}

/**
 * Semantic table with sortable headers (aria-sort), a real <button> in the
 * first cell for selection, and ArrowUp/ArrowDown to move between rows.
 */
export function DataTable<T extends { id: string }, K extends string>({
  caption,
  columns,
  rows,
  selectedId,
  onSelect,
  rowLabel,
  sortKey,
  sortDir,
  onSort,
  issueCount,
}: {
  caption: string;
  columns: Column<T, K>[];
  rows: T[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  rowLabel: (row: T) => string;
  sortKey: K;
  sortDir: SortDir;
  onSort: (key: K) => void;
  issueCount: (row: T) => number;
}) {
  const body = useRef<HTMLTableSectionElement>(null);

  const focusRow = (index: number) => {
    const row = rows[index];
    if (!row) return;
    onSelect(row.id);
    body.current?.querySelectorAll<HTMLButtonElement>("button[data-row-select]")[index]?.focus();
  };

  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      <caption className="sr-only">{caption}{t(". Use the arrow keys to move between rows.")}</caption>
      <thead className="sticky top-0 z-10 bg-background">
        <tr>
          {columns.map((c) => {
            const active = c.sortKey !== undefined && c.sortKey === sortKey;
            return (
              <th
                key={c.id}
                scope="col"
                aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
                className={cn("border-b border-border px-3 py-2 font-medium text-muted-foreground", c.align === "right" ? "text-right" : "text-left", c.className)}
              >
                {c.sortKey ? (
                  <button
                    type="button"
                    onClick={() => onSort(c.sortKey!)}
                    className={cn("inline-flex items-center gap-1 rounded-sm hover:text-foreground", active && "text-foreground", c.align === "right" && "flex-row-reverse")}
                  >
                    {tx(c.label)}
                    {active ? (
                      sortDir === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />
                    ) : (
                      <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />
                    )}
                    <span className="sr-only">{active ? t(", sorted {v}", { v: sortDir === "asc" ? t("ascending") : t("descending") }) : t(", sort")}</span>
                  </button>
                ) : (
                  tx(c.label)
                )}
              </th>
            );
          })}
          <th scope="col" className="border-b border-border px-3 py-2 text-right font-medium text-muted-foreground">
            
            {t("Issues")}
          </th>
        </tr>
      </thead>
      <tbody
        ref={body}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          const idx = rows.findIndex((r) => r.id === selectedId);
          e.preventDefault();
          focusRow(e.key === "ArrowDown" ? Math.min(rows.length - 1, idx + 1) : Math.max(0, idx - 1));
        }}
      >
        {rows.map((row) => {
          const selected = row.id === selectedId;
          const issues = issueCount(row);
          return (
            <tr
              key={row.id}
              aria-selected={selected}
              data-testid="table-row"
              onClick={() => onSelect(row.id)}
              className={cn("cursor-pointer transition-colors hover:bg-accent/60", selected && "bg-accent shadow-[inset_2px_0_0_var(--brand)]")}
            >
              {columns.map((c, i) => (
                <td key={c.id} className={cn("border-b border-border/60 px-3 py-2", c.align === "right" && "text-right tabular-nums", c.className)}>
                  {i === 0 ? (
                    <button type="button" data-row-select aria-pressed={selected} aria-label={t("Select {row}", { row: rowLabel(row) })} className="w-full truncate text-left font-medium" onClick={(e) => { e.stopPropagation(); onSelect(row.id); }}>
                      {c.render(row)}
                    </button>
                  ) : (
                    c.render(row)
                  )}
                </td>
              ))}
              <td className="border-b border-border/60 px-3 py-2 text-right">
                {issues > 0 ? (
                  <span className="inline-flex items-center gap-1 text-destructive">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    {issues}
                    <span className="sr-only"> {issues === 1 ? t("validation issue") : t("validation issues")}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    <span aria-hidden>—</span>
                    <span className="sr-only">{t("None")}</span>
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function nextSort<K extends string>(current: { key: K; dir: SortDir }, key: K): { key: K; dir: SortDir } {
  return current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" };
}
