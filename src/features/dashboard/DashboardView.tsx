import { AlertTriangle, CheckCircle2, Shield, Sparkles, Unlink, UserX, Users, Waves, type LucideIcon } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { routeHref } from "@/app/router";
import { PageHeader } from "@/components/common/states";
import { computeProjectStats } from "@/domain/stats";
import { useProject } from "@/store/context";
import { fmt, t, tx } from "@/i18n";

const ENTITY_VIEW = { character: "characters", skill: "skills", item: "equipment", encounter: "encounters", rules: "settings", balance: "settings" } as const;
const ENTITY_LABEL = { character: "Character", skill: "Skill", item: "Item", encounter: "Encounter", rules: "Rules", balance: "Balance targets" } as const;

export function DashboardView() {
  const project = useProject();
  const stats = useMemo(() => computeProjectStats(project), [project]);
  const maxClass = Math.max(1, ...stats.classes.map((c) => c.count));

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader
        title={t("Dashboard")}
        description={
          <>
            {project.name}
            {project.isSample && t(" — editable demo data")}
            {t(". Every number here is computed from the project's current data.")}
          </>
        }
      />
      <div className="flex flex-col gap-6 p-6">
        <section aria-label={t("Project metrics")} className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-7">
          <Stat icon={Users} label={t("Characters")} value={stats.characterCount} href={routeHref({ view: "characters" })} />
          <Stat icon={Sparkles} label={t("Skills")} value={stats.skillCount} href={routeHref({ view: "skills" })} />
          <Stat icon={Shield} label={t("Items")} value={stats.itemCount} href={routeHref({ view: "equipment" })} />
          <Stat icon={Waves} label={t("Encounters")} value={stats.encounterCount} href={routeHref({ view: "encounters" })} />
          <Stat icon={Unlink} label={t("Unused skills")} value={stats.unusedSkills.length} tone={stats.unusedSkills.length ? "warn" : "ok"} />
          <Stat icon={UserX} label={t("Characters without skills")} value={stats.charactersWithoutSkills} tone={stats.charactersWithoutSkills ? "warn" : "ok"} />
          <Stat icon={AlertTriangle} label={t("Validation issues")} value={stats.issueCount} tone={stats.issueCount ? "error" : "ok"} />
        </section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Panel title={t("Validation issues")}>
            {stats.issues.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="size-4 text-success" aria-hidden /> {t("No issues. All values are within their allowed ranges.")}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {stats.issues.map((i, n) => (
                  <li key={n} className="flex items-start gap-2 py-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                    <span className="min-w-0">
                      {i.entity === "rules" || i.entity === "balance" ? (
                        <a className="font-medium underline-offset-2 hover:underline" href={routeHref({ view: "settings" })}>
                          {i.entity === "rules" ? t("Project rules") : t("Balance targets")}
                        </a>
                      ) : (
                        <a
                          className="font-medium underline-offset-2 hover:underline"
                          href={routeHref({ view: ENTITY_VIEW[i.entity], ...(i.entityId ? { id: i.entityId } : {}) })}
                        >
                          {tx(ENTITY_LABEL[i.entity])} “{i.entityName || t("Unnamed")}”
                        </a>
                      )}
                      <span className="text-muted-foreground"> — {fmt(i.msg)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("Unused skills")}>
            {stats.unusedSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground">{stats.skillCount === 0 ? t("No skills yet.") : t("Every skill is assigned to at least one character.")}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {stats.unusedSkills.map((s) => (
                  <li key={s.id}>
                    <a href={routeHref({ view: "skills", id: s.id })} className="inline-block rounded-md border border-border px-2 py-1 text-sm hover:bg-accent">
                      {s.name || t("Unnamed")}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("Characters by class")}>
            {stats.classes.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("No characters yet.")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {stats.classes.map((c) => (
                  <li key={c.name} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-3 text-sm">
                    <span className="truncate">{c.name}</span>
                    <span className="h-2 rounded-full bg-muted" aria-hidden>
                      <span className="block h-2 rounded-full bg-brand" style={{ width: `${(c.count / maxClass) * 100}%` }} />
                    </span>
                    <span className="text-right tabular-nums">{c.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("Combat rules")} action={<a className="text-sm text-brand-text underline-offset-2 hover:underline" href={routeHref({ view: "settings" })}>{t("Edit")}</a>}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t("Damage formula")}</dt>
              <dd>{project.rules.damageFormula === "ratio" ? t("Ratio (K = {ratioK})", { ratioK: project.rules.ratioK }) : t("Subtractive")}</dd>
              <dt className="text-muted-foreground">{t("Max battle time")}</dt>
              <dd className="tabular-nums">{project.rules.maxBattleTime} s</dd>
              <dt className="text-muted-foreground">{t("Max events")}</dt>
              <dd className="tabular-nums">{project.rules.maxEvents.toLocaleString()}</dd>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">{t("Used by every simulation in the Combat Lab and Versions A/B tests.")}</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone, href }: { icon: LucideIcon; label: string; value: number; tone?: "ok" | "warn" | "error"; href?: string }) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className={tone === "error" ? "size-4 text-destructive" : tone === "warn" ? "size-4 text-warning" : "size-4 text-brand"} aria-hidden />
        {label}
      </span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {tone && tone !== "ok" && <span className="text-xs text-muted-foreground">{tone === "error" ? t("Needs attention") : t("Worth checking")}</span>}
    </>
  );
  const cls = "flex flex-col gap-1 rounded-lg border border-border bg-card p-4";
  return href ? (
    <a href={href} className={`${cls} transition-colors hover:border-brand`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card p-4" aria-label={title}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
