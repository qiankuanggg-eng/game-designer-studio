import {
  BarChart3,
  ChevronDown,
  Coins,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  Play,
  Settings2,
  Shield,
  Sparkles,
  Swords,
  Users,
  Waves,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/context";
import { ExportButton, ImportButton } from "./ImportExport";
import { navigate, routeHref, type View } from "./router";
import { SaveStatus } from "./SaveStatus";

interface NavItem {
  view: View;
  label: string;
  icon: LucideIcon;
  needsProject: boolean;
}

const LIVE: NavItem[] = [
  { view: "workspace", label: "Workspace", icon: FolderOpen, needsProject: false },
  { view: "dashboard", label: "Dashboard", icon: LayoutDashboard, needsProject: true },
  { view: "characters", label: "Characters", icon: Users, needsProject: true },
  { view: "skills", label: "Skills", icon: Sparkles, needsProject: true },
  { view: "settings", label: "Project Settings", icon: Settings2, needsProject: true },
];

/** Not built yet. Listed (disabled, with milestone) so the roadmap is visible — no fake functionality. */
const PLANNED: { label: string; icon: LucideIcon; milestone: string; what: string }[] = [
  { label: "Combat Lab", icon: Swords, milestone: "M2", what: "Seeded 1v1 battle simulation" },
  { label: "Analytics", icon: BarChart3, milestone: "M3", what: "Win rates with confidence intervals" },
  { label: "Versions", icon: GitBranch, milestone: "M3", what: "Snapshots and A/B comparison" },
  { label: "Encounters", icon: Waves, milestone: "M4", what: "Multi-enemy waves and difficulty curves" },
  { label: "Equipment", icon: Shield, milestone: "M4", what: "Stat stacking from gear" },
  { label: "Economy", icon: Coins, milestone: "M4", what: "Resource sources and sinks" },
];

export function AppShell({ view, children }: { view: View; children: ReactNode }) {
  return (
    <div className="grid h-dvh grid-cols-[232px_minmax(0,1fr)] grid-rows-[56px_minmax(0,1fr)] bg-background text-foreground">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <TopBar />
      <Sidebar view={view} />
      <main id="main" tabIndex={-1} className="min-h-0 min-w-0 overflow-hidden outline-none">
        {children}
      </main>
    </div>
  );
}

function TopBar() {
  const current = useAppStore((s) => s.current);
  const projects = useAppStore((s) => s.projects);
  const openProject = useAppStore((s) => s.openProject);

  return (
    <header className="col-span-2 flex items-center gap-3 border-b border-border bg-sidebar px-4">
      <a href={routeHref({ view: "workspace" })} className="flex items-center gap-2 rounded-md pr-2 font-semibold" aria-label="Game Designer Studio — go to Workspace">
        <span className="grid size-7 place-items-center rounded-md bg-primary text-xs font-bold text-primary-foreground" aria-hidden>
          GD
        </span>
        <span className="hidden text-sm lg:inline">Game Designer Studio</span>
      </a>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="max-w-72" aria-label={`Current project: ${current?.name ?? "none"}. Switch project`}>
            <span className="truncate">{current?.name ?? "No project open"}</span>
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>Switch project</DropdownMenuLabel>
          {projects.length === 0 && <DropdownMenuItem disabled>No projects yet</DropdownMenuItem>}
          {projects.map((p) => (
            <DropdownMenuItem
              key={p.id}
              onSelect={async () => {
                const r = await openProject(p.id);
                if (r.ok) navigate({ view: "dashboard" });
              }}
            >
              <span className="truncate">{p.name}</span>
              {p.id === current?.id && <span className="ml-auto text-xs text-muted-foreground">Open</span>}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate({ view: "workspace" })}>All projects…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {current?.isSample && (
        <Badge variant="outline" className="border-brand text-brand-text">
          Demo data · editable
        </Badge>
      )}

      <div className="ml-auto flex items-center gap-2">
        <SaveStatus />
        <div className="mx-1 h-6 w-px bg-border" aria-hidden />
        <ImportButton />
        <ExportButton />
        <Button size="sm" variant="outline" disabled aria-describedby="run-planned-note">
          <Play aria-hidden />
          Run simulation
        </Button>
        <span id="run-planned-note" className="text-xs text-muted-foreground">
          Planned · M2
        </span>
      </div>
    </header>
  );
}

function Sidebar({ view }: { view: View }) {
  const hasProject = useAppStore((s) => s.current !== null);
  return (
    <nav aria-label="Modules" className="flex min-h-0 flex-col gap-6 overflow-y-auto border-r border-border bg-sidebar px-3 py-4">
      <ul className="flex flex-col gap-0.5">
        {LIVE.map((item) => {
          const disabled = item.needsProject && !hasProject;
          const active = view === item.view;
          const Icon = item.icon;
          return (
            <li key={item.view}>
              {disabled ? (
                <span
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground/70"
                  aria-disabled="true"
                  title="Open a project first"
                >
                  <Icon className="size-4" aria-hidden />
                  {item.label}
                  <span className="sr-only"> (open a project first)</span>
                </span>
              ) : (
                <a
                  href={routeHref({ view: item.view })}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-sidebar-accent",
                    active && "bg-sidebar-accent font-medium shadow-[inset_2px_0_0_var(--brand)]",
                  )}
                >
                  <Icon className={cn("size-4", active ? "text-brand" : "text-muted-foreground")} aria-hidden />
                  {item.label}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {!hasProject && <p className="px-2.5 text-xs text-muted-foreground">Open or create a project in the Workspace to edit it.</p>}

      <div>
        <h2 id="planned-heading" className="px-2.5 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Planned
        </h2>
        <p className="px-2.5 pb-2 text-xs text-muted-foreground">Not built yet — shown so the roadmap is visible.</p>
        <ul aria-labelledby="planned-heading" className="flex flex-col gap-0.5">
          {PLANNED.map((p) => {
            const Icon = p.icon;
            return (
              <li key={p.label} aria-disabled="true" className="flex items-start gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground" title={p.what}>
                <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block">{p.label}</span>
                  <span className="block text-xs">{p.what}</span>
                </span>
                <Badge variant="outline" className="shrink-0 text-[10px] text-muted-foreground">
                  {p.milestone}
                </Badge>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
