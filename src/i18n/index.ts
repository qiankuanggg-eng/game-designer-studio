import { format, translate, type Msg, type MsgKey, type MsgParam } from "./core";
import { currentLang } from "./lang";

export * from "./core";
export * from "./lang";

/**
 * Translate in the current language. Views call this during render; the app
 * remounts its view tree when the language changes (see App.tsx), so no hook
 * wiring is needed in each component.
 */
export const t = (key: MsgKey, params?: Record<string, MsgParam>) => translate(currentLang(), key, params);
/** For runtime strings that may not be in the dictionary (falls back to the input). */
export const tx = (s: string): string => translate(currentLang(), s as MsgKey);
export const fmt = (m: Msg) => format(m, currentLang());
export const numLocale = () => (currentLang() === "zh" ? "zh-CN" : "en");
