import { FolderOpen } from "lucide-react";
import { useEffect, useRef } from "react";
import { EmptyState, ErrorState, LoadingState, ViewErrorBoundary } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CharactersView } from "@/features/characters/CharactersView";
import { AnalyticsView } from "@/features/analytics/AnalyticsView";
import { CombatLabView } from "@/features/combat/CombatLabView";
import { EconomyView } from "@/features/economy/EconomyView";
import { EncountersView } from "@/features/encounters/EncountersView";
import { EquipmentView } from "@/features/equipment/EquipmentView";
import { VersionsView } from "@/features/versions/VersionsView";
import { DashboardView } from "@/features/dashboard/DashboardView";
import { SettingsView } from "@/features/settings/SettingsView";
import { SkillsView } from "@/features/skills/SkillsView";
import { WorkspaceView } from "@/features/workspace/WorkspaceView";
import { useAppStore } from "@/store/context";
import { AppShell } from "./AppShell";
import { navigate, useRoute, type View } from "./router";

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
  useEffect(() => {
    document.title = `${TITLES[route.view]} · Game Designer Studio`;
  }, [route.view]);

  if (status === "loading")
    return (
      <div className="grid h-dvh place-items-center bg-background">
        <LoadingState label="Loading your projects…" />
      </div>
    );
  if (status === "error")
    return (
      <div className="grid h-dvh place-items-center bg-background p-6">
        <div className="max-w-lg">
          <ErrorState
            title="Couldn't open local storage"
            message={`${loadError ?? "Unknown error."} Game Designer Studio keeps projects in this browser's IndexedDB. Private browsing or blocked site storage can prevent it from opening.`}
            onRetry={() => void init()}
          />
        </div>
      </div>
    );

  return (
    <TooltipProvider>
      <AppShell view={route.view}>
        <ViewErrorBoundary resetKey={route.view}>
          <ProjectGate view={route.view} />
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
  if (opening) return <LoadingState label="Opening project…" />;
  if (!hasProject)
    return (
      <div className="p-6">
        <EmptyState icon={FolderOpen} title="No project open" actions={<Button onClick={() => navigate({ view: "workspace" })}>Go to Workspace</Button>}>
          Open or create a project in the Workspace to use {TITLES[view]}.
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
