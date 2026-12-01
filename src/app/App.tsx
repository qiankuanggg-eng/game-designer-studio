import { FolderOpen } from "lucide-react";
import { lazy, Suspense, useEffect, useRef } from "react";
import { EmptyState, ErrorState, LoadingState, ViewErrorBoundary } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAppStore } from "@/store/context";
import { AppShell, runRedo, runUndo } from "./AppShell";
import { navigate, useRoute, type View } from "./router";
import { t, tx, useHtmlLang, useLangStore } from "@/i18n";

// Views are code-split: each loads on first visit, keeping the initial bundle small.
const AnalyticsView = lazy(() => import("@/features/analytics/AnalyticsView").then((m) => ({ default: m.AnalyticsView })));
const CharactersView = lazy(() => import("@/features/characters/CharactersView").then((m) => ({ default: m.CharactersView })));
const CombatLabView = lazy(() => import("@/features/combat/CombatLabView").then((m) => ({ default: m.CombatLabView })));
const DashboardView = lazy(() => import("@/features/dashboard/DashboardView").then((m) => ({ default: m.DashboardView })));
const EconomyView = lazy(() => import("@/features/economy/EconomyView").then((m) => ({ default: m.EconomyView })));
const EncountersView = lazy(() => import("@/features/encounters/EncountersView").then((m) => ({ default: m.EncountersView })));
const EquipmentView = lazy(() => import("@/features/equipment/EquipmentView").then((m) => ({ default: m.EquipmentView })));
const SettingsView = lazy(() => import("@/features/settings/SettingsView").then((m) => ({ default: m.SettingsView })));
const SkillsView = lazy(() => import("@/features/skills/SkillsView").then((m) => ({ default: m.SkillsView })));
const VersionsView = lazy(() => import("@/features/versions/VersionsView").then((m) => ({ default: m.VersionsView })));
const WorkspaceView = lazy(() => import("@/features/workspace/WorkspaceView").then((m) => ({ default: m.WorkspaceView })));

const TITLES: Record<View, string> = {
  workspace: "Workspace",
  dashboard: "Dashboard",
  characters: "Characters",
  skills: "Skills",
  equipment: "Equipment",
  combat: "Combat Lab",
  encounters: "Encounters",
  economy: "Economy",
  analytics: "Analytics",
  versions: "Versions",
  settings: "Project Settings",
};

export function App() {
  const status = useAppStore((s) => s.status);
  const loadError = useAppStore((s) => s.loadError);
  const init = useAppStore((s) => s.init);
  const flushSave = useAppStore((s) => s.flushSave);
  const route = useRoute();
  const saveStatus = useAppStore((s) => s.save.status);
  const pendingRef = useRef(false);
  pendingRef.current = saveStatus !== "saved";

  useEffect(() => {
    void init();
  }, [init]);

  // Persist immediately when the tab is hidden/closed, and warn if a save is outstanding.
  useEffect(() => {
    const onHide = () => void flushSave();
    const onVisibility = () => document.visibilityState === "hidden" && onHide();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingRef.current) e.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flushSave]);
  const lang = useLangStore((s) => s.lang);
  useHtmlLang();
  useEffect(() => {
    document.title = t("{v} · Game Designer Studio", { v: tx(TITLES[route.view]) });
  }, [route.view, lang]);

  // Undo / redo shortcuts. Inside text fields the browser's own text undo applies instead.
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        runUndo(undo);
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        runRedo(redo);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  if (status === "loading")
    return (
      <div className="grid h-dvh place-items-center bg-background">
        <LoadingState label={t("Loading your projects…")} />
      </div>
    );
  if (status === "error")
    return (
      <div className="grid h-dvh place-items-center bg-background p-6">
        <div className="max-w-lg">
          <ErrorState
            title={t("Couldn't open local storage")}
            message={t("{v} Game Designer Studio keeps projects in this browser's IndexedDB. Private browsing or blocked site storage can prevent it from opening.", { v: loadError ?? t("Unknown error.") })}
            onRetry={() => void init()}
          />
        </div>
      </div>
    );

  // Switching language remounts the view tree so every label re-renders in the new language.
  // Project data, open project, route and runs live in the store/URL and are unaffected.
  return (
    <TooltipProvider key={lang}>
      <AppShell view={route.view}>
        <ViewErrorBoundary resetKey={route.view}>
          <Suspense fallback={<LoadingState label={t("Loading {v}…", { v: tx(TITLES[route.view]) })} />}>
            <ProjectGate view={route.view} />
          </Suspense>
        </ViewErrorBoundary>
      </AppShell>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}

function ProjectGate({ view }: { view: View }) {
  const hasProject = useAppStore((s) => s.current !== null);
  const opening = useAppStore((s) => s.opening);
  if (view === "workspace") return <WorkspaceView />;
  if (opening) return <LoadingState label={t("Opening project…")} />;
  if (!hasProject)
    return (
      <div className="p-6">
        <EmptyState icon={FolderOpen} title={t("No project open")} actions={<Button onClick={() => navigate({ view: "workspace" })}>{t("Go to Workspace")}</Button>}>
          
          {t("Open or create a project in the Workspace to use {v}.", { v: tx(TITLES[view]) })}
        </EmptyState>
      </div>
    );
  switch (view) {
    case "dashboard":
      return <DashboardView />;
    case "characters":
      return <CharactersView />;
    case "skills":
      return <SkillsView />;
    case "equipment":
      return <EquipmentView />;
    case "combat":
      return <CombatLabView />;
    case "encounters":
      return <EncountersView />;
    case "economy":
      return <EconomyView />;
    case "analytics":
      return <AnalyticsView />;
    case "versions":
      return <VersionsView />;
    case "settings":
      return <SettingsView />;
  }
}
