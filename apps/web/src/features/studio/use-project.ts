import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mergeStudioDocs, mergeText, nearestText, sameValue, shareValue, type StudioDoc, type StudioProject, type StudioProjectSummary } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api, ApiError } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import { onServerEvent } from "@/lib/use-server-events";
import { assetArrived, dropSpares, forgetAssets, keepAssets, loadDoc } from "./engine/assets";
import { closeInput, stopRecording } from "./engine/recorder";
import { player } from "./engine/player";
import { wakePlugins } from "./engine/plugin-host";
import { stillSaving } from "./engine/uploads";
import { keepNotesCaret, notesCaret } from "./notes-box";
import { joinSplits, resumeSplits } from "./splits";
import { keepOwn } from "./own-view";
import { useStudio } from "./studio-store";

const listKey = ["studio", "projects"] as const;

export const refreshProjects = () => void queryClient.invalidateQueries({ queryKey: listKey });

export const useProjects = () => useQuery({ queryKey: listKey, queryFn: () => api.get<StudioProjectSummary[]>("/studio/projects") });

export function useProjectActions() {
  const client = useQueryClient();
  const refresh = () => void client.invalidateQueries({ queryKey: listKey });
  return {
    create: useMutation({ mutationFn: (body: { title?: string; doc?: StudioDoc; folderId?: string }) => api.post<StudioProject>("/studio/projects", body), onSuccess: refresh }),
    rename: useMutation({ mutationFn: ({ id, title }: { id: string; title: string }) => api.put(`/studio/projects/${id}`, { title }), onSuccess: refresh }),
    duplicate: useMutation({ mutationFn: (id: string) => api.post<StudioProject>(`/studio/projects/${id}/duplicate`), onSuccess: refresh }),
    remove: useMutation({
      mutationFn: (id: string) => api.del(`/studio/projects/${id}`),
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: ["studio"] });
        toast.success("Moved to the trash, it stays there for 30 days");
      },
    }),
  };
}

let saving: Promise<void> | null = null;
let known: Pick<StudioProject, "id" | "title" | "doc" | "rev"> | null = null;
let run = -1;
let unsure: { notes: string; run: number }[] = [];
let held = false;
let composing = false;
let editing = "";
const together = () => useStudio.getState().shared;
let lastSave = 0;

for (const type of ["pointerdown", "pointerup", "pointercancel"]) window.addEventListener(type, () => (held = type === "pointerdown"), true);
for (const type of ["compositionstart", "compositionend"]) window.addEventListener(type, () => (composing = type === "compositionstart"), true);

async function handsOff() {
  const late = performance.now() + 3000;
  while (held || (composing && performance.now() < late)) await new Promise((r) => setTimeout(r, 120));
}

async function takeIn(fresh: StudioProject) {
  await handsOff();
  const s = useStudio.getState();
  if (!known || s.projectId !== fresh.id || fresh.rev <= known.rev) return;
  const notes = nearestText([known.doc.notes, ...unsure.map((u) => u.notes)], fresh.doc.notes);
  if (notes !== known.doc.notes) run = unsure.find((u) => u.notes === notes)?.run ?? -1;
  const from = notes === known.doc.notes ? known.doc : { ...known.doc, notes };
  const theirs = { ...fresh, doc: shareValue(from, fresh.doc) };
  s.setShared(theirs.people.length > 0);
  const mine = useStudio.getState().base;
  const merged = mergeStudioDocs(from, mine, theirs.doc, run);
  if (merged.notes !== mine.notes) keepNotesCaret(mergeText(notes, mine.notes, theirs.doc.notes, run));
  if (run >= 0) run = mergeText(notes, notes, theirs.doc.notes).at(run);
  const doc = sameValue(merged, mine) ? mine : merged;
  const title = s.title === known.title ? theirs.title : s.title;
  known = theirs;
  unsure = [];
  joinSplits(mine, doc);
  s.takeIn(doc, title, title === theirs.title && sameValue(doc, theirs.doc), together() ? (d) => mergeStudioDocs(from, d, theirs.doc) : undefined);
  void loadDoc(doc);
}

async function followProject(id: string, rev: number) {
  await saving;
  if (useStudio.getState().projectId !== id || !known || rev <= known.rev) return;
  await takeIn(await api.get<StudioProject>(`/studio/projects/${id}`));
}

async function readRights(id: string) {
  const fresh = await api.get<StudioProject>(`/studio/projects/${id}`);
  const s = useStudio.getState();
  if (s.projectId !== id) return;
  s.setShared(fresh.people.length > 0);
  if (sameValue(s.rights, fresh.rights)) return;
  const lost = s.rights.edit && !fresh.rights.edit;
  if (lost && s.recording) await stopRecording().catch(() => undefined);
  if (lost) known = fresh;
  s.setRights(fresh.rights, lost ? fresh.doc : undefined);
  if (lost) toast.info("You can listen to this project now, but not change it");
  else if (!s.rights.edit && fresh.rights.edit) toast.success("You can edit this project now");
}

export async function saveProject(): Promise<void> {
  if (saving) {
    await saving;
    if (useStudio.getState().saveState !== "dirty") return;
  }
  const { projectId, title, base: doc, revision, set, saveState, rights } = useStudio.getState();
  if (!projectId || saveState === "saved" || !rights.edit) return;
  set({ saveState: "saving" });
  const began = performance.now();
  const from = known?.id === projectId ? known : null;
  const caret = notesCaret(doc.notes);
  saving = api
    .put<StudioProjectSummary>(`/studio/projects/${projectId}`, { title: title.trim() || "New Project", doc, base: from?.rev })
    .then(
      (saved) => {
        const now = useStudio.getState();
        if (now.projectId !== projectId) return;
        known = { id: projectId, title, doc, rev: saved.rev };
        unsure = [];
        if (doc.notes !== from?.doc.notes) run = caret;
        now.setShared(saved.people.length > 0);
        lastSave = performance.now() - began;
        const same = useStudio.getState().revision === revision && now.title === title;
        set({ saveState: same ? "saved" : "dirty", savedAt: saved.updatedAt });
        void queryClient.invalidateQueries({ queryKey: listKey });
      },
      async (err: unknown) => {
        const theirs = err instanceof ApiError && err.status === 409 ? (err.data as { project?: StudioProject }).project : undefined;
        if (theirs && from && editing !== projectId) return void (await api.put(`/studio/projects/${projectId}`, { doc: mergeStudioDocs(from.doc, doc, theirs.doc), base: theirs.rev }).catch(() => undefined));
        if (useStudio.getState().projectId !== projectId) return;
        set({ saveState: theirs ? "dirty" : "error" });
        if (theirs) await takeIn(theirs);
        else unsure = [...unsure.slice(-9), { notes: doc.notes, run: caret }];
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
        run = -1;
        unsure = [];
        useStudio.getState().open(project);
        setState({ status: "ready", message: "" });
        void loadDoc(project.doc);
        void wakePlugins();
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
        void wakePlugins();
        if (tidy) clearTimeout(tidy);
        tidy = setTimeout(dropSpares, 10_000);
      }
      if (s.projectId === id && s.shared && s.own !== p.own && p.projectId === id) keepOwn(id, s);
      if (s.projectId !== id || s.saveState === "saving" || s.saveState === "saved") return;
      if (s.revision === p.revision && s.title === p.title && s.saveState === p.saveState) return;
      if (together() && timer && s.saveState !== "error") return;
      if (timer) clearTimeout(timer);
      const wait = s.saveState === "error" ? 8000 : together() ? Math.min(1500, 300 + lastSave * 2) : 1500;
      timer = setTimeout(() => {
        timer = null;
        void saveProject();
      }, wait);
    });
    const leaving = (e: BeforeUnloadEvent) => {
      const { saveState, recording } = useStudio.getState();
      if (saveState === "saved" && !recording && !stillSaving()) return;
      void saveProject();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    const offEvents = onServerEvent((event) => {
      if (event.type === "studioAsset" && event.projectId === id) return assetArrived(event.assetId, useStudio.getState().doc);
      if (event.type !== "studio" || event.projectId !== id) return;
      if (event.label === "People") {
        void readRights(id).catch(() => undefined);
      }
      if (event.gone) setState({ status: "error", message: "This project is in the trash, or it isn't shared with you anymore" });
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
