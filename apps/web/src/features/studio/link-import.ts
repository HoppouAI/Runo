import { create } from "zustand";
import { maxLinks, webLink, type StudioLinkState } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { placeClips } from "./actions";
import { loadAsset } from "./engine/assets";
import { player } from "./engine/player";
import { mayEdit, useStudio } from "./studio-store";

export type LinkItem = { key: string; url: string; title: string; doing: string; progress: number; state: "going" | "done" | "failed"; error: string; projectId: string; beat: number };

export const useLinks = create<{ open: boolean; items: LinkItem[] }>(() => ({ open: false, items: [] }));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const change = (key: string, patch: Partial<LinkItem>) => useLinks.setState((s) => ({ items: s.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
const find = (key: string) => useLinks.getState().items.find((i) => i.key === key);
const wanted = ({ key, projectId }: LinkItem) => !!find(key) && useStudio.getState().projectId === projectId;

export function useLinksGoing() {
  const projectId = useStudio((s) => s.projectId);
  return useLinks((s) => s.items).filter((i) => i.state === "going" && i.projectId === projectId);
}

export const dropLink = (key: string) => useLinks.setState((s) => ({ items: s.items.filter((i) => i.key !== key) }));
export const forgetLinks = () => useLinks.setState((s) => ({ items: s.items.filter((i) => i.state === "going") }));

export function readLinks(text: string) {
  const parts = text.split(/[\s,]+(?=\S)/).map((p) => p.trim()).filter(Boolean);
  const good = [...new Set(parts.map(webLink).filter(Boolean))];
  return { links: good.slice(0, maxLinks), bad: parts.filter((p) => !webLink(p)).length, extra: Math.max(0, good.length - maxLinks) };
}

async function follow(item: LinkItem) {
  let id = "";
  let misses = 0;
  try {
    let state = await api.post<StudioLinkState>("/studio/links", { url: item.url });
    id = state.id;
    while (state.stage === "waiting" || state.stage === "running") {
      if (!wanted(item)) return;
      change(item.key, { title: state.title, doing: state.doing, progress: state.progress });
      await wait(400);
      try {
        state = await api.get<StudioLinkState>(`/studio/links/${id}`);
        misses = 0;
      } catch (err) {
        if (++misses > 10) throw err;
      }
    }
    if (!wanted(item)) return;
    const { asset } = state;
    if (!asset) throw new Error(state.error || "That link could not be imported");
    if (!mayEdit()) return dropLink(item.key);
    placeClips([{ name: asset.name, assetId: asset.id, seconds: asset.seconds }], { beat: item.beat });
    loadAsset(asset.id).catch(() => undefined);
    change(item.key, { state: "done", title: asset.name, progress: 1, doing: "Added" });
  } catch (err) {
    const error = err instanceof Error ? err.message : "That link could not be imported";
    if (!useLinks.getState().open && wanted(item)) toast.error(`${find(item.key)?.title || item.url}: ${error}`);
    change(item.key, { state: "failed", error });
  } finally {
    if (!useLinks.getState().open) dropLink(item.key);
    if (id) void api.del(`/studio/links/${id}`).catch(() => undefined);
  }
}

export function importLinks(urls: string[]) {
  if (!mayEdit()) return;
  const { projectId } = useStudio.getState();
  const beat = player.position();
  const added = urls.map((url): LinkItem => ({ key: crypto.randomUUID(), url, title: "", doing: "Looking it up", progress: 0, state: "going", error: "", projectId, beat }));
  useLinks.setState((s) => ({ items: [...s.items, ...added] }));
  for (const item of added) void follow(item);
}

export function retryLink(key: string) {
  const item = find(key);
  if (!item || !mayEdit()) return;
  change(key, { state: "going", error: "", progress: 0, doing: "Looking it up" });
  void follow(item);
}
