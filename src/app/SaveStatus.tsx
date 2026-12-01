import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveStatusLabel } from "@/persistence/autosave";
import { useAppStore } from "@/store/context";
import { t, tx } from "@/i18n";

/** Save indicator: icon + text (never colour alone), announced politely to screen readers. */
export function SaveStatus() {
  const save = useAppStore((s) => s.save);
  const hasProject = useAppStore((s) => s.current !== null);
  const retry = useAppStore((s) => s.retrySave);
  if (!hasProject) return null;

  const label = tx(saveStatusLabel(save));
  const time = save.lastSavedAt ? new Date(save.lastSavedAt).toLocaleTimeString() : undefined;
  return (
    <div className="flex items-center gap-2" data-testid="save-status" data-status={save.status}>
      <span role="status" aria-live="polite" className="flex items-center gap-1.5 text-sm" title={save.status === "saved" && time ? t("Last saved at {time}", { time: time }) : undefined}>
        {save.status === "saved" && <CheckCircle2 className="size-4 text-success" aria-hidden />}
        {(save.status === "pending" || save.status === "saving") && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        {save.status === "error" && <AlertTriangle className="size-4 text-destructive" aria-hidden />}
        <span className={save.status === "error" ? "text-destructive" : "text-muted-foreground"}>{label}</span>
        {save.status === "error" && save.error && <span className="sr-only">: {save.error}</span>}
      </span>
      {save.status === "error" && (
        <Button size="sm" variant="outline" onClick={() => void retry()} title={save.error}>
          
          {t("Retry")}
        </Button>
      )}
    </div>
  );
}
