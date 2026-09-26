import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SharedSong, SharePatch, Song, SongShare } from "@opensuno/shared";
import { api } from "@/lib/api";
import { useSettings } from "@/features/setup/use-setup";

const shareKey = (songId: string) => ["share", songId] as const;

export function useSongShare(songId: string, enabled = true) {
  return useQuery({ queryKey: shareKey(songId), queryFn: () => api.get<SongShare | null>(`/songs/${songId}/share`), enabled });
}

export function useSaveShare(songId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: SharePatch) => api.put<SongShare>(`/songs/${songId}/share`, patch),
    onSuccess: (share) => qc.setQueryData(shareKey(songId), share),
  });
}

export function useResetShare(songId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<SongShare>(`/songs/${songId}/share/reset`),
    onSuccess: (share) => qc.setQueryData(shareKey(songId), share),
  });
}

export function useStopShare(songId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.del(`/songs/${songId}/share`),
    onSuccess: () => qc.setQueryData(shareKey(songId), null),
  });
}

export function useShareUrl() {
  const base = (useSettings().data?.publicUrl.trim() || window.location.origin).replace(/\/+$/, "");
  return (token: string, at?: number) => `${base}/s/${token}${at && at >= 1 ? `?t=${Math.floor(at)}` : ""}`;
}

export function useSharedSong(token: string) {
  return useQuery({ queryKey: ["shared", token], queryFn: () => api.get<SharedSong>(`/share/${token}`), retry: false });
}

export function useRemixShared(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ song: Song }>(`/share/${token}/remix`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["songs"] }),
  });
}
