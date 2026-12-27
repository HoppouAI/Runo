import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mergeStudioDocs, sameValue, type StudioDoc, type StudioProject, type StudioProjectSummary } from "@runo/shared";
import { api, ApiError } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import { onServerEvent } from "@/lib/use-server-events";
import { dropSpares, forgetAssets, keepAssets, loadDoc } from "./engine/assets";
import { closeInput } from "./engine/recorder";
import { player } from "./engine/player";
import { stillSaving } from "./engine/uploads";
import { joinSplits, resumeSplits } from "./splits";
import { useStudio } from "./studio-store";

const listKey = ["studio", "projects"] as const;

export const refreshProjects = () => void queryClient.invalidateQueries({ queryKey: listKey });

export const useProjects = () => useQuery({ queryKey: listKey, queryFn: () => api.get<StudioProjectSummary[]>("/studio/projects") });

export function useProjectActions() {
  const client = useQueryClient();
  const refresh = () => void client.invalidateQueries({ queryKey: listKey });
  return {
    create: useMutation({ mutationFn: (body: { title?: string; doc?: StudioDoc }) => api.post<StudioProject>("/studio/projects", body), onSuccess: refresh }),
    rename: useMutation({ mutationFn: ({ id, title }: { id: string; title: string }) => api.put(`/studio/projects/${id}`, { title }), onSuccess: refresh }),
    duplicate: useMutation({ mutationFn: (id: string) => api.post<StudioProject>(`/studio/projects/${id}/duplicate`), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api.del(`/studio/projects/${id}`), onSuccess: refresh }),
  };
}

let saving: Promise<void> | null = null;
let known: Pick<StudioProject, "id" | "title" | "doc" | "rev"> | null = null;
let held = false;
let editing = "";

for (const type of ["pointerdown", "pointerup", "pointercancel"]) window.addEventListener(type, () => (held = type === "pointerdown"), true);

async function handsOff() {
  while (held) await new Promise((r) => setTimeout(r, 120));
}

async function takeIn(theirs: StudioProject) {
  await handsOff();
  const s = useStudio.getState();
  if (!known || s.projectId !== theirs.id || theirs.rev <= known.rev) return;
  const merged = mergeStudioDocs(known.doc, s.doc, theirs.doc);
  const doc = sameValue(merged, s.doc) ? s.doc : merged;
  const title = s.title === known.title ? theirs.title : s.title;
  known = theirs;
  joinSplits(s.doc, doc);
  s.takeIn(doc, title, title === theirs.title && sameValue(doc, theirs.doc));
  void loadDoc(doc);
}

async function followProject(id: string, rev: number) {
  await saving;
  if (useStudio.getState().projectId !== id || !known || rev <= known.rev) return;
  await takeIn(await api.get<StudioProject>(`/studio/projects/${id}`));
}

export async function saveProject(): Promise<void> {
  if (saving) {
    await saving;
    if (useStudio.getState().saveState !== "dirty") return;
  }
  const { projectId, title, doc, revision, set, saveState } = useStudio.getState();
  if (!projectId || saveState === "saved") return;
  set({ saveState: "saving" });
  const from = known?.id === projectId ? known : null;
  saving = api
    .put<StudioProjectSummary>(`/studio/projects/${projectId}`, { title: title.trim() || "New Project", doc, base: from?.rev })
    .then(
      (saved) => {
        const now = useStudio.getState();
        if (now.projectId !== projectId) return;
        known = { id: projectId, title, doc, rev: saved.rev };
        const same = now.revision === revision && now.title === title;
        set({ saveState: same ? "saved" : "dirty", savedAt: saved.updatedAt });
        void queryClient.invalidateQueries({ queryKey: listKey });
      },
      async (err: unknown) => {
        const theirs = err instanceof ApiError && err.status === 409 ? (err.data as { project?: StudioProject }).project : undefined;
        if (theirs && from && editing !== projectId) return void (await api.put(`/studio/projects/${projectId}`, { doc: mergeStudioDocs(from.doc, doc, theirs.doc), base: theirs.rev }).catch(() => undefined));
        if (useStudio.getState().projectId !== projectId) return;
        set({ saveState: theirs ? "dirty" : "error" });
        if (theirs) await takeIn(theirs);
      },
    )
    .finally(() => {
      saving = null;
    });
  return saving;
}

export function useOpenProject(id: string) {
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; message: string }>({ status: "loading", message: "" });
  useEffect(() => {
    let gone = false;
    editing = id;
    setState({ status: "loading", message: "" });
    api.get<StudioProject>(`/studio/projects/${id}`).then(
      (project) => {
        if (gone) return;
        resumeSplits(project.doc);
        known = project;
        useStudio.getState().open(project);
        setState({ status: "ready", message: "" });
        void loadDoc(project.doc);
      },
      (err: unknown) => !gone && setState({ status: "error", message: err instanceof Error ? err.message : "The project could not be opened" }),
    );
    return () => {
      gone = true;
      editing = "";
      void saveProject();
      closeInput();
      player.close();
      forgetAssets();
    };
  }, [id]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let tidy: ReturnType<typeof setTimeout> | null = null;
    const off = useStudio.subscribe((s, p) => {
      if (s.doc !== p.doc) {
        keepAssets(s.doc);
        if (tidy) clearTimeout(tidy);
        tidy = setTimeout(dropSpares, 10_000);
      }
      if (s.projectId !== id || s.saveState === "saving" || s.saveState === "saved") return;
      if (s.revision === p.revision && s.title === p.title && s.saveState === p.saveState) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void saveProject(), s.saveState === "error" ? 8000 : 1500);
    });
    const leaving = (e: BeforeUnloadEvent) => {
      const { saveState, recording } = useStudio.getState();
      if (saveState === "saved" && !recording && !stillSaving()) return;
      void saveProject();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    const offEvents = onServerEvent((event) => {
      if (event.type !== "studio" || event.projectId !== id) return;
      if (event.gone) setState({ status: "error", message: "This project was deleted" });
      else void followProject(id, event.rev).catch(() => undefined);
    });
    const back = () => {
      if (!document.hidden) void api.get<StudioProjectSummary[]>("/studio/projects").then((list) => followProject(id, list.find((p) => p.id === id)?.rev ?? 0)).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      off();
      offEvents();
      document.removeEventListener("visibilitychange", back);
      if (timer) clearTimeout(timer);
      if (tidy) clearTimeout(tidy);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [id]);
  return state;
}
