import { Plus, Search, Users, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { navigate, useRoute } from "@/app/router";
import { DataTable, nextSort, type Column, type SortDir } from "@/components/common/DataTable";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { distinctClasses, queryCharacters, type CharacterSortKey } from "@/domain/operations";
import type { Character } from "@/domain/types";
import { validateCharacter } from "@/domain/validation";
import { useAppStore, useProject } from "@/store/context";
import { CharacterInspector } from "./CharacterInspector";
import { t } from "@/i18n";

const ALL = "__all";
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

export function CharactersView() {
  const project = useProject();
  const addCharacter = useAppStore((s) => s.addCharacter);
  const route = useRoute();
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState(ALL);
  const [sort, setSort] = useState<{ key: CharacterSortKey; dir: SortDir }>({ key: "name", dir: "asc" });

  const skillIds = useMemo(() => new Set(project.skills.map((s) => s.id)), [project.skills]);
  const classes = useMemo(() => distinctClasses(project.characters), [project.characters]);
  const rows = useMemo(
    () =>
      queryCharacters(project.characters, {
        search,
        ...(classFilter !== ALL ? { classFilter } : {}),
        sortKey: sort.key,
        sortDir: sort.dir,
      }),
    [project.characters, search, classFilter, sort],
  );
  const selected = project.characters.find((c) => c.id === route.id);
  const select = (id: string) => navigate({ view: "characters", id }, { replace: true });

  const columns: Column<Character, CharacterSortKey>[] = [
    { id: "name", label: "Name", sortKey: "name", className: "max-w-48", render: (c) => c.name || <span className="text-muted-foreground italic">{t("Unnamed")}</span> },
    { id: "class", label: "Class", sortKey: "class", render: (c) => c.class || <span className="text-muted-foreground">—</span> },
    { id: "level", label: "Lv", sortKey: "level", align: "right", render: (c) => c.level },
    { id: "hp", label: "HP", sortKey: "hp", align: "right", render: (c) => c.hp },
    { id: "atk", label: "ATK", sortKey: "attack", align: "right", render: (c) => c.attack },
    { id: "def", label: "DEF", sortKey: "defense", align: "right", render: (c) => c.defense },
    { id: "int", label: "Interval", sortKey: "attackInterval", align: "right", render: (c) => `${c.attackInterval}s` },
    { id: "crit", label: "Crit", sortKey: "critChance", align: "right", render: (c) => `${pct(c.critChance)} ×${c.critMultiplier}` },
    { id: "skills", label: "Skills", align: "right", render: (c) => c.skillIds.length },
  ];

  const create = () => {
    const r = addCharacter({ name: t("New Character") });
    if (r.ok) select(r.value);
    else toast.error(r.errors.join(" "));
  };
  const filtered = search.trim() !== "" || classFilter !== ALL;

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col" aria-label={t("Characters list")}>
        <PageHeader
          title={t("Characters")}
          description={t("Combatant stats. Select a row to edit it in the Inspector.")}
          actions={
            <Button size="sm" onClick={create}>
              <Plus aria-hidden /> {t("New character")}
            </Button>
          }
        />
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" placeholder={t("Search name, class, notes")} aria-label={t("Search characters")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger aria-label={t("Filter by class")} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("All classes")}</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filtered && (
            <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setClassFilter(ALL); }}>
              <X aria-hidden /> {t("Clear filters")}
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {t("{shown} of {total} shown", { shown: rows.length, total: project.characters.length })}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-6">
          {project.characters.length === 0 ? (
            <div className="p-3">
              <EmptyState icon={Users} title={t("No characters yet")} actions={<Button onClick={create}><Plus aria-hidden /> {t("New character")}</Button>}>
                
                {t("Characters are the combatants you'll balance. Give them stats and an ordered list of skills.")}
              </EmptyState>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-3">
              <EmptyState icon={Search} title={t("No characters match")} actions={<Button variant="outline" onClick={() => { setSearch(""); setClassFilter(ALL); }}>{t("Clear filters")}</Button>}>
                
                {t("Nothing matches the current search or class filter.")}
              </EmptyState>
            </div>
          ) : (
            <DataTable
              caption={t("Characters")}
              columns={columns}
              rows={rows}
              selectedId={selected?.id}
              onSelect={select}
              rowLabel={(c) => c.name || t("unnamed character")}
              sortKey={sort.key}
              sortDir={sort.dir}
              onSort={(k) => setSort((s) => nextSort(s, k))}
              issueCount={(c) => validateCharacter(c, skillIds).length}
            />
          )}
        </div>
      </section>
      <aside aria-label={t("Inspector")} className="flex w-[360px] shrink-0 flex-col border-l border-border bg-card max-xl:w-[320px]">
        {selected ? (
          <CharacterInspector key={selected.id} character={selected} />
        ) : (
          <div className="p-6 text-sm text-muted-foreground">
            <h2 className="mb-1 font-semibold text-foreground">{t("Inspector")}</h2>
            
            {t("Select a character to edit its stats and skill priority.")}
          </div>
        )}
      </aside>
    </div>
  );
}
