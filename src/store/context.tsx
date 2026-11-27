import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import type { AppActions, AppState, AppStore } from "./appStore";

const StoreContext = createContext<AppStore | null>(null);

export function StoreProvider({ store, children }: { store: AppStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useAppStore<T>(selector: (s: AppState & AppActions) => T): T {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useAppStore must be used inside <StoreProvider>.");
  return useStore(store, selector);
}

/** The open project. Only call from views rendered when a project is open. */
export function useProject() {
  const p = useAppStore((s) => s.current);
  if (!p) throw new Error("No project is open.");
  return p;
}

/** Stable action references (actions never change identity). */
export function useActions(): AppActions {
  return useAppStore((s) => s) as AppActions;
}
