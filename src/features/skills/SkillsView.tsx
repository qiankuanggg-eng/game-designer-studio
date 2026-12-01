import { Plus, Search, Sparkles, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { navigate, useRoute } from "@/app/router";
import { DataTable, nextSort, type Column, type SortDir } from "@/components/common/DataTable";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { querySkills, totalDamageMultiplier, type SkillQuery, type SkillSortKey } from "@/domain/operations";
import type { Skill } from "@/domain/types";
import { validateSkill } from "@/domain/validation";
import { useAppStore, useProject } from "@/store/context";
import { SkillInspector } from "./SkillInspector";
import { t } from "@/i18n";

type Usage = NonNullable<SkillQuery["usage"]>;

export function SkillsView() {
  const project = useProject();
  const addSkill = useAppStore((s) => s.addSkill);
  const route = useRoute();
  const [search, setSearch] = useState("");
  const [usage, setUsage] = useState<Usage>("all");
  const [sort, setSort] = useState<{ key: SkillSortKey; dir: SortDir }>({ key: "name", dir: "asc" });

  const usedBy = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of project.characters) for (const sid of c.skillIds) m.set(sid, [...(m.get(sid) ?? []), c.name]);
    return m;
  }, [project.characters]);
  const rows = useMemo(() => querySkills(project, { search, usage, sortKey: sort.key, sortDir: sort.dir }), [project, search, usage, sort]);
  const selected = project.skills.find((s) => s.id === route.id);
  const select = (id: string) => navigate({ view: "skills", id }, { replace: true });

  const columns: Column<Skill, SkillSortKey>[] = [
    { id: "name", label: "Name", sortKey: "name", className: "max-w-56", render: (s) => s.name || <span className="text-muted-foreground italic">{t("Unnamed")}</span> },
    { id: "cd", label: "Cooldown", sortKey: "cooldown", align: "right", render: (s) => `${s.cooldown}s` },
    { id: "mult", label: t("Damage ×"), sortKey: "multiplier", align: "right", render: (s) => `×${totalDamageMultiplier(s)}` },
    { id: "crit", label: t("Can crit"), render: (s) => (s.canCrit ? t("Yes") : t("No")) },
    {
      id: "used",
      label: t("Used by"),
      sortKey: "usedBy",
      render: (s) => {
        const names = usedBy.get(s.id) ?? [];
        return names.length ? <span className="line-clamp-1">{names.join(", ")}</span> : <span className="text-muted-foreground">{t("Unused")}</span>;
      },
    },
  ];

  const create = () => {
    const r = addSkill({ name: t("New Skill") });
    if (r.ok) select(r.value);
    else toast.error(r.errors.join(" "));
  };
  const clear = () => {
    setSearch("");
    setUsage("all");
  };
  const filtered = search.trim() !== "" || usage !== "all";

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col" aria-label={t("Skills list")}>
        <PageHeader
          title={t("Skills")}
          description={t("Reusable abilities. Assign them to characters; a character's skill order is its cast priority.")}
          actions={
            <Button size="sm" onClick={create}>
              <Plus aria-hidden /> {t("New skill")}
            </Button>
          }
        />
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" placeholder={t("Search name or description")} aria-label={t("Search skills")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
          <Select value={usage} onValueChange={(v) => setUsage(v as Usage)}>
            <SelectTrigger aria-label={t("Filter by usage")} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("All skills")}</SelectItem>
              <SelectItem value="used">{t("Used")}</SelectItem>
              <SelectItem value="unused">{t("Unused")}</SelectItem>
            </SelectContent>
          </Select>
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clear}>
              <X aria-hidden /> {t("Clear filters")}
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {t("{shown} of {total} shown", { shown: rows.length, total: project.skills.length })}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-6">
          {project.skills.length === 0 ? (
            <div className="p-3">
              <EmptyState icon={Sparkles} title={t("No skills yet")} actions={<Button onClick={create}><Plus aria-hidden /> {t("New skill")}</Button>}>
                
                {t("Skills replace a basic attack when they are off cooldown. M1 supports damage effects; more effect types are planned.")}
              </EmptyState>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-3">
              <EmptyState icon={Search} title={t("No skills match")} actions={<Button variant="outline" onClick={clear}>{t("Clear filters")}</Button>}>
                
                {t("Nothing matches the current search or usage filter.")}
              </EmptyState>
            </div>
          ) : (
            <DataTable
              caption={t("Skills")}
              columns={columns}
              rows={rows}
              selectedId={selected?.id}
              onSelect={select}
              rowLabel={(s) => s.name || t("unnamed skill")}
              sortKey={sort.key}
              sortDir={sort.dir}
              onSort={(k) => setSort((s) => nextSort(s, k))}
              issueCount={(s) => validateSkill(s).length}
            />
          )}
        </div>
      </section>
      <aside aria-label={t("Inspector")} className="flex w-[360px] shrink-0 flex-col border-l border-border bg-card max-xl:w-[320px]">
        {selected ? (
          <SkillInspector key={selected.id} skill={selected} />
        ) : (
          <div className="p-6 text-sm text-muted-foreground">
            <h2 className="mb-1 font-semibold text-foreground">{t("Inspector")}</h2>
            
            {t("Select a skill to edit its cooldown and effects.")}
          </div>
        )}
      </aside>
    </div>
  );
}
