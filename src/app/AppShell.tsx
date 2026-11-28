import {
  BarChart3,
  ChevronDown,
  Coins,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  Play,
  Redo2,
  Undo2,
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
import { toast } from "sonner";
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
  { view: "equipment", label: "Equipment", icon: Shield, needsProject: true },
  { view: "combat", label: "Combat Lab", icon: Swords, needsProject: true },
  { view: "encounters", label: "Encounters", icon: Waves, needsProject: true },
  { view: "economy", label: "Economy", icon: Coins, needsProject: true },
  { view: "analytics", label: "Analytics", icon: BarChart3, needsProject: true },
  { view: "versions", label: "Versions", icon: GitBranch, needsProject: true },
  { view: "settings", label: "Project Settings", icon: Settings2, needsProject: true },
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
      <a href={routeHref({ view: "workspace" })} className="flex items-center gap-2 rounded-md pr-2 font-semibold" title="Go to Workspace">
        <span className="grid size-7 place-items-center rounded-md bg-primary text-xs font-bold text-primary-foreground" aria-hidden>
          GD
        </span>
        <span className="sr-only text-sm lg:not-sr-only">Game Designer Studio</span>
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
        <UndoRedo />
        <SaveStatus />
        <div className="mx-1 h-6 w-px bg-border" aria-hidden />
        <ImportButton />
        <ExportButton />
        <Button size="sm" disabled={!current} title={current ? "Open the Combat Lab" : "Open a project first"} onClick={() => navigate({ view: "combat" })}>
          <Play aria-hidden />
          Run simulation
        </Button>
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

    </nav>
  );
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl+";

export function runUndo(undo: () => string | null) {
  const label = undo();
  if (label) toast(`Undid: ${label}`);
}
export function runRedo(redo: () => string | null) {
  const label = redo();
  if (label) toast(`Redid: ${label}`);
}

function UndoRedo() {
  const hasProject = useAppStore((s) => s.current !== null);
  const past = useAppStore((s) => s.history.past);
  const future = useAppStore((s) => s.history.future);
  const { undo, redo } = useAppStore((s) => s);
  if (!hasProject) return null;
  const u = past.at(-1)?.label;
  const r = future.at(-1)?.label;
  return (
    <div className="flex items-center" role="group" aria-label="History">
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={!u}
        onClick={() => runUndo(undo)}
        aria-label={u ? `Undo: ${u}` : "Undo (nothing to undo)"}
        aria-keyshortcuts={isMac ? "Meta+Z" : "Control+Z"}
        title={u ? `Undo: ${u} (${MOD}Z)` : "Nothing to undo"}
        data-testid="undo"
      >
        <Undo2 aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={!r}
        onClick={() => runRedo(redo)}
        aria-label={r ? `Redo: ${r}` : "Redo (nothing to redo)"}
        aria-keyshortcuts={isMac ? "Meta+Shift+Z" : "Control+Shift+Z Control+Y"}
        title={r ? `Redo: ${r} (${MOD}${isMac ? "⇧Z" : "Shift+Z"})` : "Nothing to redo"}
        data-testid="redo"
      >
        <Redo2 aria-hidden />
      </Button>
    </div>
  );
}
