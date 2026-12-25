import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { StudioDoc, StudioProject, StudioProjectSummary } from "@runo/shared";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import { dropSpares, forgetAssets, keepAssets, loadDoc } from "./engine/assets";
import { closeInput } from "./engine/recorder";
import { player } from "./engine/player";
import { stillSaving } from "./engine/uploads";
import { resumeSplits } from "./splits";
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

export async function saveProject(): Promise<void> {
  if (saving) {
    await saving;
    if (useStudio.getState().saveState !== "dirty") return;
  }
  const { projectId, title, doc, revision, set, saveState } = useStudio.getState();
  if (!projectId || saveState === "saved") return;
  set({ saveState: "saving" });
  saving = api
    .put<StudioProjectSummary>(`/studio/projects/${projectId}`, { title: title.trim() || "New Project", doc })
    .then(
      (saved) => {
        const now = useStudio.getState();
        if (now.projectId !== projectId) return;
        const same = now.revision === revision && now.title === title;
        set({ saveState: same ? "saved" : "dirty", savedAt: saved.updatedAt });
        void queryClient.invalidateQueries({ queryKey: listKey });
      },
      () => {
        if (useStudio.getState().projectId === projectId) set({ saveState: "error" });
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
    setState({ status: "loading", message: "" });
    api.get<StudioProject>(`/studio/projects/${id}`).then(
      (project) => {
        if (gone) return;
        resumeSplits(project.doc);
        useStudio.getState().open(project);
        setState({ status: "ready", message: "" });
        void loadDoc(project.doc);
      },
      (err: unknown) => !gone && setState({ status: "error", message: err instanceof Error ? err.message : "The project could not be opened" }),
    );
    return () => {
      gone = true;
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
    return () => {
      off();
      if (timer) clearTimeout(timer);
      if (tidy) clearTimeout(tidy);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [id]);
  return state;
}
