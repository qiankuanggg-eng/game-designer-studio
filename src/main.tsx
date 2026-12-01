import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { initLang } from "@/i18n";
import { createIndexedDbRepository } from "@/persistence/indexedDbRepository";
import type { ProjectRepository } from "@/persistence/types";
import { createAppStore } from "@/store/appStore";
import { StoreProvider } from "@/store/context";
import "./index.css";

const LAST_PROJECT_KEY = "gds:lastProjectId";
const lastProject = {
  get() {
    try {
      return localStorage.getItem(LAST_PROJECT_KEY);
    } catch {
      return null;
    }
  },
  set(id: string | null) {
    try {
      if (id) localStorage.setItem(LAST_PROJECT_KEY, id);
      else localStorage.removeItem(LAST_PROJECT_KEY);
    } catch {
      /* storage unavailable — non-essential */
    }
  },
};

/**
 * Repository is opened lazily inside the store's init(), so an IndexedDB
 * failure surfaces as the app's error state instead of a blank page.
 */
let repoPromise: Promise<ProjectRepository> | null = null;
const getRepo = () =>
  (repoPromise ??= createIndexedDbRepository().catch((e: unknown) => {
    repoPromise = null;
    throw e;
  }));
const lazyRepo: ProjectRepository = {
  listProjects: () => getRepo().then((r) => r.listProjects()),
  getProject: (id) => getRepo().then((r) => r.getProject(id)),
  putProject: (p) => getRepo().then((r) => r.putProject(p)),
  deleteProject: (id) => getRepo().then((r) => r.deleteProject(id)),
  addActivity: (e) => getRepo().then((r) => r.addActivity(e)),
  listActivity: (n) => getRepo().then((r) => r.listActivity(n)),
  putRun: (x) => getRepo().then((r) => r.putRun(x)),
  listRuns: (id) => getRepo().then((r) => r.listRuns(id)),
  deleteRun: (id) => getRepo().then((r) => r.deleteRun(id)),
  addSnapshot: (x) => getRepo().then((r) => r.addSnapshot(x)),
  listSnapshots: (id) => getRepo().then((r) => r.listSnapshots(id)),
  deleteSnapshot: (id) => getRepo().then((r) => r.deleteSnapshot(id)),
};

const store = createAppStore(lazyRepo, { lastProject });

void initLang().then(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <StoreProvider store={store}>
        <App />
      </StoreProvider>
    </StrictMode>,
  ),
);
