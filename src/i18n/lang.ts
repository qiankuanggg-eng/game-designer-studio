import { useEffect } from "react";
import { create } from "zustand";
import { loadZh, type Lang } from "./core";

const KEY = "gds:lang";

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = typeof navigator !== "undefined" ? navigator.languages?.[0] ?? navigator.language : "en";
  return nav?.toLowerCase().startsWith("zh") ? "zh" : "en";
}

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => Promise<void>;
}

export const useLangStore = create<LangState>()((set) => ({
  lang: detect(),
  setLang: async (lang) => {
    if (lang === "zh") await loadZh();
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      /* non-essential */
    }
    set({ lang });
  },
}));

export const currentLang = () => useLangStore.getState().lang;

/** Call before the first render: loads the Chinese dictionary if the saved/browser language needs it. */
export async function initLang() {
  if (useLangStore.getState().lang === "zh") {
    try {
      await loadZh();
    } catch {
      useLangStore.setState({ lang: "en" }); // chunk failed to load: fall back to English rather than show keys
    }
  }
}

/** Keeps <html lang> in sync for screen readers and fonts. */
export function useHtmlLang() {
  const lang = useLangStore((s) => s.lang);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);
}
