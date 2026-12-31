import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import type { StudioHere, StudioInvite, StudioRights, StudioSharing, StudioSpot } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { useSettings } from "@/features/setup/use-setup";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";
import { player } from "../engine/player";
import { useStudio } from "../studio-store";

export const clientId = crypto.randomUUID();
const stillMs = 10_000;
const rollingMs = 1000;

const peopleKey = (id: string) => ["studio", "people", id] as const;

export const useHere = create<{ here: StudioHere[] }>(() => ({ here: [] }));
export const useSync = create<{ on: boolean }>(() => ({ on: false }));

export const useSharing = (id: string) => useQuery({ queryKey: peopleKey(id), queryFn: () => api.get<StudioSharing>(`/studio/projects/${id}/people`), enabled: id !== "" });

export function useSharingActions(id: string) {
  const client = useQueryClient();
  const keep = (sharing: StudioSharing) => client.setQueryData(peopleKey(id), sharing);
  const refresh = () => void client.invalidateQueries({ queryKey: ["studio"] });
  return {
    link: useMutation({ mutationFn: (fresh: boolean) => api.post<StudioSharing>(`/studio/projects/${id}/link`, { fresh }), onSuccess: keep }),
    closeLink: useMutation({ mutationFn: () => api.del<StudioSharing>(`/studio/projects/${id}/link`), onSuccess: keep }),
    setRights: useMutation({ mutationFn: ({ userId, rights }: { userId: string; rights: StudioRights }) => api.put<StudioSharing>(`/studio/projects/${id}/people/${userId}/rights`, rights), onSuccess: keep }),
    setLinkRights: useMutation({ mutationFn: (rights: StudioRights) => api.put<StudioSharing>(`/studio/projects/${id}/link/rights`, rights), onSuccess: keep }),
    handOver: useMutation({
      mutationFn: (userId: string) => api.put<StudioSharing>(`/studio/projects/${id}/owner`, { userId }),
      onSuccess: (sharing) => {
        keep(sharing);
        void client.invalidateQueries({ queryKey: ["studio", "projects"] });
      },
    }),
    remove: useMutation({ mutationFn: (userId: string) => api.del(`/studio/projects/${id}/people/${userId}`), onSuccess: refresh }),
  };
}

export const useInvite = (token: string) => useQuery({ queryKey: ["studio", "join", token], queryFn: () => api.get<StudioInvite>(`/studio/join/${encodeURIComponent(token)}`), retry: false });
export const useJoin = (token: string) => useMutation({ mutationFn: () => api.post<{ projectId: string }>(`/studio/join/${encodeURIComponent(token)}`) });

export function useLinkTo(page: "join" | "preset") {
  const base = (useSettings().data?.publicUrl.trim() || window.location.origin).replace(/\/+$/, "");
  return (token: string) => `${base}/studio/${page}/${token}`;
}

export const onlyHere = (url: string) => /^https?:\/\/(localhost|127\.|\[::1\])/.test(url);

export function usePresence(id: string) {
  const client = useQueryClient();
  const sharing = useSharing(id).data;
  const together = (sharing?.members.length ?? 0) > 0;
  const mine = sharing?.mine;
  const was = useRef({ id, mine });
  useEffect(() => {
    if (was.current.id === id && was.current.mine === false && mine) toast.success("This project is yours now");
    was.current = { id, mine };
  }, [id, mine]);
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type === "studioHere" && event.projectId === id) useHere.setState({ here: event.here.filter((h) => h.clientId !== clientId) });
        if (event.type === "studio" && event.projectId === id && event.label === "People") void client.invalidateQueries({ queryKey: peopleKey(id) });
      }),
    [client, id],
  );
  useEffect(() => {
    if (!together) return;
    const path = `/studio/projects/${id}/here`;
    let sentAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const send = () => {
      timer = null;
      sentAt = performance.now();
      const { trackId, playing } = useStudio.getState();
      const spot: StudioSpot = { clientId, trackId: trackId ?? "", beat: Math.round(player.position() * 100) / 100, playing, sync: useSync.getState().on };
      api.post<StudioHere[]>(path, spot).then((here) => useHere.setState({ here: here.filter((h) => h.clientId !== clientId) })).catch(() => undefined);
    };
    const soon = () => (timer ??= setTimeout(send, Math.max(60, 250 - (performance.now() - sentAt))));
    const off = useStudio.subscribe((s, p) => void ((s.trackId !== p.trackId || s.playing !== p.playing) && soon()));
    const offSync = useSync.subscribe(soon);
    let seeks = player.seeks;
    const beat = setInterval(() => {
      const due = useStudio.getState().playing ? rollingMs : seeks !== player.seeks ? 0 : stillMs;
      seeks = player.seeks;
      if (performance.now() - sentAt >= due - 50) send();
    }, 500);
    const leave = () => void navigator.sendBeacon(`/api${path}`, new Blob([JSON.stringify({ clientId, gone: true } satisfies StudioSpot)], { type: "application/json" }));
    window.addEventListener("pagehide", leave);
    send();
    return () => {
      off();
      offSync();
      useSync.setState({ on: false });
      clearInterval(beat);
      if (timer) clearTimeout(timer);
      window.removeEventListener("pagehide", leave);
      leave();
      useHere.setState({ here: [] });
    };
  }, [id, together]);
}
