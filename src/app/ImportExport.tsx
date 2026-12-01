import { AlertTriangle, Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Project } from "@/domain/types";
import type { ImportCheck, ImportMode } from "@/store/appStore";
import { useAppStore } from "@/store/context";
import { downloadText } from "@/lib/download";
import { navigate } from "./router";
import { numLocale, t } from "@/i18n";

/**
 * Import a project JSON file. Never overwrites silently:
 *  - invalid → readable error list
 *  - new     → confirm summary
 *  - same ID as an existing project → Replace (explicit) / Import as copy / Cancel
 */
export function ImportButton({ variant = "outline" }: { variant?: "outline" | "ghost" | "default" }) {
  const input = useRef<HTMLInputElement>(null);
  const checkImport = useAppStore((s) => s.checkImport);
  const commitImport = useAppStore((s) => s.commitImport);
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setFileName(file.name);
    try {
      setCheck(checkImport(await file.text()));
    } catch (e) {
      setCheck({ kind: "invalid", errors: [t("Could not read the file: {e}", { e: e instanceof Error ? e.message : String(e) })] });
    }
  }

  async function commit(project: Project, mode: ImportMode) {
    setBusy(true);
    try {
      await commitImport(project, mode);
      toast.success(mode === "copy" ? t("Imported a copy of \"{name}\".", { name: project.name }) : t("Imported \"{name}\".", { name: project.name }));
      setCheck(null);
      navigate({ view: "dashboard" });
    } catch (e) {
      toast.error(t("Import failed: {e}", { e: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  }

  const summary = (p: Project) => t("{count} characters · {count2} skills", { count: p.characters.length, count2: p.skills.length });

  return (
    <>
      <Button variant={variant} size="sm" onClick={() => input.current?.click()}>
        <Upload aria-hidden />
        
        {t("Import JSON")}
      </Button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-label={t("Choose a project JSON file to import")}
        data-testid="import-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void onFile(f);
        }}
      />
      <Dialog open={check !== null} onOpenChange={(o) => !o && !busy && setCheck(null)}>
        <DialogContent className="sm:max-w-lg">
          {check?.kind === "invalid" && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-destructive" aria-hidden /> {t("Can't import this file")}
                </DialogTitle>
                <DialogDescription>
                  {t("{file} was not imported. Nothing in your workspace changed.", { file: fileName })}
                </DialogDescription>
              </DialogHeader>
              <ul className="max-h-64 list-disc space-y-1 overflow-auto rounded-md bg-muted p-3 pl-7 text-sm" aria-label={t("Problems found")}>
                {check.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <DialogFooter>
                <Button onClick={() => setCheck(null)}>{t("Close")}</Button>
              </DialogFooter>
            </>
          )}
          {check?.kind === "new" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("Import “{name}”?", { name: check.project.name })}</DialogTitle>
                <DialogDescription>
                  {summary(check.project)}{t(". It will be added as a new project; existing projects are not changed.")}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCheck(null)} disabled={busy}>
                  
                  {t("Cancel")}
                </Button>
                <Button onClick={() => void commit(check.project, "new")} disabled={busy}>
                  
                  {t("Import")}
                </Button>
              </DialogFooter>
            </>
          )}
          {check?.kind === "conflict" && (
            <>
              <DialogHeader>
                <DialogTitle>{t("This project already exists")}</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>
                      
                      {t("The file contains “{name}” ({summary}), which has the same ID as your project “{existing}” (last changed {when}).", { name: check.project.name, summary: summary(check.project), existing: check.existingName, when: new Date(check.existingUpdatedAt).toLocaleString(numLocale()) })}
                    </p>
                    <p>
                      <strong className="text-foreground">{t("Replace")}</strong> {t("overwrites your current version and cannot be undone.")}{" "}
                      <strong className="text-foreground">{t("Import as copy")}</strong> {t("keeps both.")}
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCheck(null)} disabled={busy} autoFocus>
                  
                  {t("Cancel")}
                </Button>
                <Button variant="destructive" onClick={() => void commit(check.project, "replace")} disabled={busy}>
                  
                  {t("Replace existing")}
                </Button>
                <Button onClick={() => void commit(check.project, "copy")} disabled={busy}>
                  
                  {t("Import as copy")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ExportButton() {
  const exportCurrent = useAppStore((s) => s.exportCurrent);
  const hasProject = useAppStore((s) => s.current !== null);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={!hasProject}
      title={hasProject ? t("Download the open project as JSON") : t("Open a project to export it")}
      onClick={() => {
        const out = exportCurrent();
        if (!out) return;
        downloadText(out.fileName, out.text, "application/json");
        toast.success(t("Exported {fileName}", { fileName: out.fileName }));
      }}
    >
      <Download aria-hidden />
      
      {t("Export JSON")}
    </Button>
  );
}
