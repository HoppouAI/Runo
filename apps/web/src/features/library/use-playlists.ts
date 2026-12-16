import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BulkSongBody, Playlist, SongSummary as Song } from "@runo/shared";
import { api } from "@/lib/api";
import { songKeys } from "@/features/songs/use-songs";

export const playlistKeys = {
  all: ["playlists"] as const,
  detail: (id: string) => ["playlists", "detail", id] as const,
};

export type PlaylistDetail = { playlist: Playlist; songs: Song[] };

export function usePlaylists() {
  return useQuery({ queryKey: playlistKeys.all, queryFn: () => api.get<Playlist[]>("/playlists") });
}

export function usePlaylist(id: string | null) {
  return useQuery({
    queryKey: playlistKeys.detail(id ?? ""),
    queryFn: () => api.get<PlaylistDetail>(`/playlists/${id}`),
    enabled: !!id,
  });
}

export function usePlaylistsContaining(songIds: string[], enabled = true) {
  const key = [...songIds].sort().join(",");
  return useQuery({
    queryKey: [...playlistKeys.all, "containing", key],
    queryFn: () => api.get<Record<string, string[]>>(`/playlists/containing?ids=${encodeURIComponent(key)}`),
    enabled: enabled && songIds.length > 0,
  });
}

function useInvalidatePlaylists() {
  const client = useQueryClient();
  return () => void client.invalidateQueries({ queryKey: playlistKeys.all });
}

export function useCreatePlaylist() {
  const invalidate = useInvalidatePlaylists();
  return useMutation({
    mutationFn: (body: { name: string; description?: string }) => api.post<Playlist>("/playlists", body),
    onSuccess: invalidate,
  });
}

export function usePatchPlaylist() {
  const invalidate = useInvalidatePlaylists();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { name?: string; description?: string } }) => api.patch<Playlist>(`/playlists/${id}`, patch),
    onSuccess: invalidate,
  });
}

export function useDeletePlaylist() {
  const invalidate = useInvalidatePlaylists();
  return useMutation({ mutationFn: (id: string) => api.del(`/playlists/${id}`), onSuccess: invalidate });
}

export function useAddToPlaylist() {
  const invalidate = useInvalidatePlaylists();
  return useMutation({
    mutationFn: ({ id, songIds }: { id: string; songIds: string[] }) => api.post<Playlist>(`/playlists/${id}/songs`, { ids: songIds }),
    onSuccess: invalidate,
  });
}

export function useRemoveFromPlaylist() {
  const invalidate = useInvalidatePlaylists();
  return useMutation({
    mutationFn: ({ id, songId }: { id: string; songId: string }) => api.del<Playlist>(`/playlists/${id}/songs/${songId}`),
    onSuccess: invalidate,
  });
}

export function useReorderPlaylist() {
  const invalidate = useInvalidatePlaylists();
  return useMutation({
    mutationFn: ({ id, songIds }: { id: string; songIds: string[] }) => api.put<Playlist>(`/playlists/${id}/order`, { ids: songIds }),
    onSuccess: invalidate,
  });
}

export function useEmptyTrash() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (workspaceId?: string) => api.post<{ ok: true; count: number }>("/songs/trash/empty", { workspaceId }),
    onSuccess: () => {
      void client.resetQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: playlistKeys.all });
    },
  });
}

export function useBulkSongs() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkSongBody) => api.post<{ ok: true; count: number }>("/songs/bulk", body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: playlistKeys.all });
    },
  });
}
