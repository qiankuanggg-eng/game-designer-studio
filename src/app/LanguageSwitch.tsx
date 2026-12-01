import { useEffect, useRef } from "react";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t, useLangStore } from "@/i18n";

/** The view tree remounts on a language change; this brings focus back to the switch afterwards. */
let refocus = false;

/** Toggles the interface between English and Simplified Chinese. Saved data is never translated. */
export function LanguageSwitch() {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (refocus) {
      refocus = false;
      ref.current?.focus();
    }
  }, []);
  const next = lang === "zh" ? "en" : "zh";
  return (
    <Button
      ref={ref}
      variant="ghost"
      size="sm"
      data-testid="language-switch"
      // The accessible name starts with the visible text (WCAG 2.5.3 label-in-name).
      aria-label={t("{label} — switch interface language", { label: next === "zh" ? "中文" : "EN" })}
      title={t("Switch interface language")}
      onClick={() => {
        refocus = true;
        void setLang(next);
      }}
    >
      <Languages aria-hidden />
      <span lang={next === "zh" ? "zh-CN" : "en"}>{next === "zh" ? "中文" : "EN"}</span>
    </Button>
  );
}
