import { useSyncExternalStore } from "react";

/**
 * Minimal hash router: `#/<view>/<selectedId?>`. Hash-based so a reload keeps
 * the current view and selection without a server.
 */

export const LIVE_VIEWS = ["workspace", "dashboard", "characters", "skills", "equipment", "combat", "encounters", "economy", "analytics", "versions", "settings"] as const;
export type View = (typeof LIVE_VIEWS)[number];

export interface Route {
  view: View;
  id?: string;
}

export function parseHash(hash: string): Route {
  const [view, id] = hash.replace(/^#\/?/, "").split("/");
  const v = (LIVE_VIEWS as readonly string[]).includes(view ?? "") ? (view as View) : "workspace";
  return id ? { view: v, id: decodeURIComponent(id) } : { view: v };
}

export function routeHref(route: Route): string {
  return `#/${route.view}${route.id ? `/${encodeURIComponent(route.id)}` : ""}`;
}

export function navigate(route: Route, opts: { replace?: boolean } = {}): void {
  const href = routeHref(route);
  if (opts.replace) history.replaceState(null, "", href);
  else if (location.hash !== href) history.pushState(null, "", href);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  window.addEventListener("popstate", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
    window.removeEventListener("popstate", cb);
  };
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => "");
  return parseHash(hash);
}
