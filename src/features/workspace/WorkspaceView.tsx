import { AlertTriangle, BookOpen, FolderOpen, History, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ImportButton } from "@/app/ImportExport";
import { navigate } from "@/app/router";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TextAreaField, TextField } from "@/components/common/fields";
import { EmptyState, LoadingState, PageHeader } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ActivityKind, ProjectSummary } from "@/persistence/types";
import { useAppStore } from "@/store/context";
import { numLocale, t, tx } from "@/i18n";

const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  projectCreated: "Created",
  projectOpened: "Opened",
  projectRenamed: "Renamed",
  projectDeleted: "Deleted",
  projectImported: "Imported",
  projectExported: "Exported",
  sampleReset: "Reset sample",
  snapshotCreated: "Saved version",
};

type DialogState =
  | { kind: "new" }
  | { kind: "rename"; project: ProjectSummary }
  | { kind: "delete"; id: string; name: string }
  | { kind: "reset" }
  | null;

export function WorkspaceView() {
  const projects = useAppStore((s) => s.projects);
  const corrupted = useAppStore((s) => s.corrupted);
  const activity = useAppStore((s) => s.activity);
  const opening = useAppStore((s) => s.opening);
  const currentId = useAppStore((s) => s.current?.id);
  const { openProject, openSample, deleteProject, resetSample } = useAppStore((s) => s);
  const [dialog, setDialog] = useState<DialogState>(null);

  const open = async (id: string) => {
    const r = await openProject(id);
    if (r.ok) navigate({ view: "dashboard" });
    else toast.error(r.errors.join(" "));
  };

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto" aria-labelledby="ws-title">
        <PageHeader
          title={t("Workspace")}
          description={t("Projects are stored only in this browser (IndexedDB). Export JSON to back them up or move them.")}
          actions={
            <>
              <Button size="sm" onClick={() => setDialog({ kind: "new" })}>
                <Plus aria-hidden /> {t("New project")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => void openSample().then(() => navigate({ view: "dashboard" }))}>
                <BookOpen aria-hidden /> {t("Open sample project")}
              </Button>
              <ImportButton />
            </>
          }
        />
        <h2 id="ws-title" className="sr-only">
          
          {t("Projects")}
        </h2>
        <div className="flex flex-col gap-4 p-6">
          {opening && <LoadingState label={t("Opening project…")} />}

          {corrupted.length > 0 && (
            <div role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-destructive">
                <AlertTriangle className="size-4" aria-hidden /> {t("{n} stored project(s) could not be read", { n: corrupted.length })}
              </p>
              <ul className="mt-2 space-y-2">
                {corrupted.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{c.id}</code>
                    <span className="text-muted-foreground">{c.errors[0]}</span>
                    <Button size="xs" variant="destructive" onClick={() => setDialog({ kind: "delete", id: c.id, name: c.id })}>
                      
                      {t("Delete record")}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {projects.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title={t("No projects yet")}
              actions={
                <>
                  <Button onClick={() => setDialog({ kind: "new" })}>
                    <Plus aria-hidden /> {t("New project")}
                  </Button>
                  <Button variant="outline" onClick={() => void openSample().then(() => navigate({ view: "dashboard" }))}>
                    <BookOpen aria-hidden /> {t("Open sample project")}
                  </Button>
                </>
              }
            >
              
              {t("Start a blank project, explore the Dark Wuxia sample (editable demo data), or import a JSON file.")}
            </EmptyState>
          ) : (
            <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2" aria-label={t("Projects")}>
              {projects.map((p) => (
                <li key={p.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="flex flex-wrap items-center gap-2 font-medium">
                        <span className="truncate">{p.name}</span>
                        {p.isSample && (
                          <Badge variant="outline" className="border-brand text-brand-text">
                            
                            {t("Demo data · editable")}
                          </Badge>
                        )}
                        {p.id === currentId && <Badge variant="secondary">{t("Open")}</Badge>}
                      </h3>
                      {p.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={t("More actions for {name}", { name: p.name })}>
                          <MoreHorizontal aria-hidden />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "rename", project: p })}>
                          <Pencil aria-hidden /> {t("Rename…")}
                        </DropdownMenuItem>
                        {p.isSample && (
                          <DropdownMenuItem onSelect={() => setDialog({ kind: "reset" })}>
                            <RotateCcw aria-hidden /> {t("Reset sample…")}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ kind: "delete", id: p.id, name: p.name })}>
                          <Trash2 aria-hidden /> {t("Delete…")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {t("{chars} characters · {skills} skills · updated {when}", { chars: p.characterCount, skills: p.skillCount, when: new Date(p.updatedAt).toLocaleString(numLocale()) })}
                    </span>
                    <Button size="sm" variant={p.id === currentId ? "outline" : "default"} onClick={() => void open(p.id)} aria-label={t("Open {name}", { name: p.name })}>
                      
                      {t("Open")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <aside aria-labelledby="activity-title" className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-border bg-card/40 lg:flex">
        <h2 id="activity-title" className="flex items-center gap-2 border-b border-border px-4 py-4 text-sm font-semibold">
          <History className="size-4 text-brand" aria-hidden /> {t("Recent activity")}
        </h2>
        {activity.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t("Nothing yet. Creating, opening, importing and exporting projects shows up here.")}</p>
        ) : (
          <ol className="flex flex-col">
            {activity.slice(0, 30).map((a, i) => (
              <li key={`${a.at}-${i}`} className="border-b border-border/60 px-4 py-2.5 text-sm">
                <span className="font-medium">{tx(ACTIVITY_LABEL[a.kind])}</span> <span className="text-muted-foreground">·</span> {a.projectName}
                <time dateTime={a.at} className="block text-xs text-muted-foreground">
                  {new Date(a.at).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        )}
      </aside>

      <ProjectFormDialog state={dialog} onClose={() => setDialog(null)} />
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("Delete \"{v}\"?", { v: dialog?.kind === "delete" ? dialog.name : "" })}
        description={t("The project and all its characters, skills and rules are removed from this browser. This cannot be undone — export it first if you may need it.")}
        confirmLabel={t("Delete project")}
        onConfirm={async () => {
          if (dialog?.kind !== "delete") return;
          await deleteProject(dialog.id);
          toast.success(t("Deleted \"{name}\".", { name: dialog.name }));
          setDialog(null);
        }}
      />
      <ConfirmDialog
        open={dialog?.kind === "reset"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("Reset the sample project?")}
        description={t("All your edits to “Dark Wuxia (Sample)” are replaced with the original demo data. This cannot be undone.")}
        confirmLabel={t("Reset sample")}
        onConfirm={async () => {
          await resetSample();
          toast.success(t("Sample project reset."));
          setDialog(null);
        }}
      />
    </div>
  );
}

function ProjectFormDialog({ state, onClose }: { state: DialogState; onClose: () => void }) {
  const isOpen = state?.kind === "new" || state?.kind === "rename";
  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {isOpen && <ProjectForm key={state.kind === "rename" ? state.project.id : "new"} state={state} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({ state, onClose }: { state: { kind: "new" } | { kind: "rename"; project: ProjectSummary }; onClose: () => void }) {
  const createProject = useAppStore((s) => s.createProject);
  const renameProject = useAppStore((s) => s.renameProject);
  const [name, setName] = useState(state.kind === "rename" ? state.project.name : "");
  const [description, setDescription] = useState(state.kind === "rename" ? state.project.description : "");
  const [touched, setTouched] = useState(false);
  const nameError = touched && name.trim() === "" ? [t("Name is required.")] : [];

  async function submit() {
    setTouched(true);
    if (!name.trim()) return;
    if (state.kind === "new") {
      await createProject(name.trim(), description);
      toast.success(t("Created \"{name}\".", { name: name.trim() }));
      navigate({ view: "dashboard" });
    } else {
      const r = await renameProject(state.project.id, { name, description });
      if (!r.ok) return void toast.error(r.errors.join(" "));
      toast.success(t("Project updated."));
    }
    onClose();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-4"
    >
      <DialogHeader>
        <DialogTitle>{state.kind === "new" ? t("New project") : t("Rename project")}</DialogTitle>
        <DialogDescription>{state.kind === "new" ? t("Starts empty with default combat rules (ratio formula, K = 100).") : t("Change the name or description.")}</DialogDescription>
      </DialogHeader>
      <TextField label={t("Name")} value={name} onCommit={setName} errors={nameError} placeholder={t("e.g. Jianghu Prototype")} />
      <TextAreaField label={t("Description (optional)")} value={description} onCommit={setDescription} rows={3} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          
          {t("Cancel")}
        </Button>
        <Button type="submit">{state.kind === "new" ? t("Create project") : t("Save")}</Button>
      </DialogFooter>
    </form>
  );
}
