import { Copy, Plus, Search, Shield, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { navigate, routeHref, useRoute } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTable, nextSort, type Column, type SortDir } from "@/components/common/DataTable";
import { NumberField, TextAreaField, TextField } from "@/components/common/fields";
import { EmptyState, PageHeader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findItemReferences } from "@/domain/operations";
import { STAT_KEYS, type Item, type StatMods } from "@/domain/types";
import { issuesByField, validateItem } from "@/domain/validation";
import { useAppStore, useProject } from "@/store/context";
import { currentLang, t, tx } from "@/i18n";

export const STAT_LABEL: Record<keyof StatMods, string> = {
  hp: "HP",
  attack: "Attack",
  defense: "Defense",
  attackInterval: "Attack interval (s)",
  critChance: "Crit chance",
  critMultiplier: "Crit multiplier",
};

/** "+15 DEF, −0.1 s interval" — sign always shown; zero modifiers omitted. */
export function modsSummary(m: StatMods): string {
  const short: Record<keyof StatMods, (v: number) => string> = {
    hp: (v) => t("{v} HP", { v }),
    attack: (v) => t("{v} ATK", { v: v }),
    defense: (v) => t("{v} DEF", { v: v }),
    attackInterval: (v) => t("{v} s interval", { v: v }),
    critChance: (v) => t("{v}% crit", { v: Math.round(v * 1000) / 10 }),
    critMultiplier: (v) => t("{v}× crit dmg", { v: v }),
  };
  const parts = STAT_KEYS.filter((k) => m[k] !== 0).map((k) => {
    const v = m[k];
    const text = short[k](Math.abs(v));
    return `${v > 0 ? "+" : "−"}${text}`;
  });
  return parts.length ? parts.join(", ") : t("No modifiers");
}

type ItemSortKey = "name" | "slot" | "cost";

export function EquipmentView() {
  const project = useProject();
  const addItem = useAppStore((s) => s.addItem);
  const route = useRoute();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: ItemSortKey; dir: SortDir }>({ key: "name", dir: "asc" });
  const equippedBy = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of project.characters) for (const id of c.equipmentIds) m.set(id, [...(m.get(id) ?? []), c.name]);
    return m;
  }, [project.characters]);
  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    const sign = sort.dir === "asc" ? 1 : -1;
    return project.items
      .filter((i) => !t || i.name.toLowerCase().includes(t) || i.slot.toLowerCase().includes(t) || i.description.toLowerCase().includes(t))
      .sort((a, b) => sign * (sort.key === "cost" ? a.cost - b.cost : a[sort.key].localeCompare(b[sort.key])) || a.name.localeCompare(b.name));
  }, [project.items, search, sort]);
  const selected = project.items.find((i) => i.id === route.id);
  const select = (id: string) => navigate({ view: "equipment", id }, { replace: true });
  const create = () => {
    const r = addItem({ name: t("New Item") });
    if (r.ok) select(r.value);
  };

  const columns: Column<Item, ItemSortKey>[] = [
    { id: "name", label: "Name", sortKey: "name", render: (i) => i.name || <span className="italic text-muted-foreground">{t("Unnamed")}</span> },
    { id: "slot", label: "Slot", sortKey: "slot", render: (i) => i.slot || <span className="text-muted-foreground">—</span> },
    { id: "mods", label: "Modifiers", render: (i) => <span className="line-clamp-1">{modsSummary(i.mods)}</span> },
    { id: "cost", label: "Cost", sortKey: "cost", align: "right", render: (i) => `${i.cost}g` },
    { id: "eq", label: t("Equipped by"), render: (i) => (equippedBy.get(i.id) ?? []).join(", ") || <span className="text-muted-foreground">{t("Nobody")}</span> },
  ];

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col" aria-label={t("Items list")}>
        <PageHeader
          title={t("Equipment")}
          description={t("Items add flat stat modifiers to whoever equips them (they stack). Their gold cost feeds the Economy view.")}
          actions={
            <Button size="sm" onClick={create}>
              <Plus aria-hidden /> {t("New item")}
            </Button>
          }
        />
        <div className="flex items-center gap-2 border-b border-border px-6 py-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" aria-label={t("Search items")} placeholder={t("Search name, slot, description")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
          <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {t("{shown} of {total} shown", { shown: rows.length, total: project.items.length })}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-6">
          {project.items.length === 0 ? (
            <div className="p-3">
              <EmptyState icon={Shield} title={t("No items yet")} actions={<Button onClick={create}><Plus aria-hidden /> {t("New item")}</Button>}>
                
                {t("Create gear with stat modifiers, then equip it from a character's Inspector. Simulations use the resulting effective stats.")}
              </EmptyState>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-3">
              <EmptyState icon={Search} title={t("No items match")} actions={<Button variant="outline" onClick={() => setSearch("")}>{t("Clear search")}</Button>} />
            </div>
          ) : (
            <DataTable
              caption={t("Items")}
              columns={columns}
              rows={rows}
              selectedId={selected?.id}
              onSelect={select}
              rowLabel={(i) => i.name || t("unnamed item")}
              sortKey={sort.key}
              sortDir={sort.dir}
              onSort={(k) => setSort((s) => nextSort(s, k))}
              issueCount={(i) => validateItem(i).length}
            />
          )}
        </div>
      </section>
      <aside aria-label={t("Inspector")} className="flex w-[360px] shrink-0 flex-col border-l border-border bg-card max-xl:w-[320px]">
        {selected ? (
          <ItemInspector key={selected.id} item={selected} />
        ) : (
          <div className="p-6 text-sm text-muted-foreground">
            <h2 className="mb-1 font-semibold text-foreground">{t("Inspector")}</h2>
            
            {t("Select an item to edit its modifiers and cost.")}
          </div>
        )}
      </aside>
    </div>
  );
}

function ItemInspector({ item }: { item: Item }) {
  const project = useProject();
  const { updateItem, duplicateItem, deleteItem } = useAppStore((s) => s);
  const [confirm, setConfirm] = useState(false);
  const errs = issuesByField(validateItem(item), currentLang());
  const refs = findItemReferences(project, item.id);
  const set = (patch: Partial<Omit<Item, "id">>) => void updateItem(item.id, patch);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          <span className="sr-only">{t("Inspector:")} </span>
          {item.name || t("Unnamed item")}
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label={t("Duplicate {name}", { name: item.name })} onClick={() => { const r = duplicateItem(item.id); if (r.ok) navigate({ view: "equipment", id: r.value }, { replace: true }); }}>
          <Copy aria-hidden />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={t("Delete {name}", { name: item.name })} onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden className="text-destructive" />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3">
          <TextField className="col-span-2" label={t("Name")} value={item.name} onCommit={(name) => set({ name })} errors={errs.name ?? []} />
          <TextField label={t("Slot")} value={item.slot} onCommit={(slot) => set({ slot })} />
          <NumberField label={t("Cost (gold)")} value={item.cost} onCommit={(cost) => set({ cost })} errors={errs.cost ?? []} suffix="g" />
        </div>
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("Modifiers (added to base stats)")}</legend>
          {STAT_KEYS.map((k) => (
            <NumberField key={k} label={tx(STAT_LABEL[k])} value={item.mods[k]} onCommit={(v) => set({ mods: { ...item.mods, [k]: v } })} errors={errs[`mods.${k}`] ?? []} hint={k === "critChance" ? t("0.05 = +5 points") : k === "attackInterval" ? t("Negative = faster") : undefined} />
          ))}
        </fieldset>
        <p className="text-sm text-muted-foreground">{modsSummary(item.mods)}</p>
        <TextAreaField label={t("Description")} value={item.description} onCommit={(description) => set({ description })} rows={2} />
        <section aria-label={t("Equipped by")} className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("Equipped by")}</h3>
          {refs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Nobody. Equip it from a character's Inspector.")}</p>
          ) : (
            <ul className="text-sm">
              {refs.map((r) => (
                <li key={r.characterId}>
                  <a className="underline-offset-2 hover:underline" href={routeHref({ view: "characters", id: r.characterId })}>
                    {r.characterName}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("Delete \"{v}\"?", { v: item.name || t("Unnamed item") })}
        description={
          refs.length === 0 ? (
            t("The item is removed from this project. This cannot be undone.")
          ) : (
            <div className="space-y-2">
              <p>{t("It is equipped by")} {refs.map((r) => r.characterName).join(", ")}.</p>
              <p>{t("Deleting it also unequips it from them. This cannot be undone.")}</p>
            </div>
          )
        }
        confirmLabel={refs.length ? t("Unequip & delete") : t("Delete item")}
        onConfirm={() => {
          const r = deleteItem(item.id, { removeReferences: refs.length > 0 });
          if (r.ok) {
            toast.success(t("Deleted \"{name}\".", { name: item.name }));
            navigate({ view: "equipment" }, { replace: true });
          }
          setConfirm(false);
        }}
      />
    </div>
  );
}
