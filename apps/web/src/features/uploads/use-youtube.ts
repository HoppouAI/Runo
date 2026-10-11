import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Job, Song, YoutubeInfo } from "@opensuno/shared";
import { api } from "@/lib/api";
import { jobKeys, songKeys } from "@/features/songs/use-songs";

export function useYoutubeStatus() {
  return useQuery({
    queryKey: ["youtube", "status"],
    queryFn: () => api.get<{ ready: boolean; version: string; binary: string }>("/youtube/status"),
    staleTime: 60_000,
  });
}

export type YoutubeImportInput = { url: string; title: string; workspaceId: string; skipAnalysis?: boolean; normalize?: boolean };

export function useYoutube() {
  const client = useQueryClient();
  const info = useMutation({
    mutationFn: (url: string) => api.post<YoutubeInfo>("/youtube/info", { url }),
  });
  const start = useMutation({
    mutationFn: (input: YoutubeImportInput) => api.post<{ song: Song; job: Job }>("/youtube", input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
  return { info, start };
}
