import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Job, PeaksDetail, Song } from "@opensuno/shared";
import { api, ApiError } from "@/lib/api";
import { uploadChunked, type Transfer } from "@/lib/chunked-upload";
import { jobKeys, songKeys } from "@/features/songs/use-songs";

export type Peaks = { peaks: number[]; duration: number };

export function useSongPeaks(id: string | null, enabled = true, detail: PeaksDetail = "overview") {
  return useQuery({
    queryKey: ["songs", "peaks", id, detail],
    queryFn: async () => {
      const res = await fetch(`/api/songs/${id}/peaks?detail=${detail}`);
      if (!res.ok) throw new ApiError(res.status, "Could not read the waveform");
      return (await res.json()) as Peaks;
    },
    enabled: enabled && !!id,
    staleTime: Infinity,
  });
}

export type { Transfer };

export type UploadInput = { file: Blob; name: string; title?: string; workspaceId: string; skipAnalysis?: boolean; normalize?: boolean; onProgress?: (transfer: Transfer) => void };

export function transferText(t: Transfer) {
  const percent = `Uploading ${Math.round(t.ratio * 100)}%`;
  if (t.ratio >= 1) return "Finishing upload";
  if (t.eta === null) return percent;
  const s = Math.round(t.eta);
  return `${percent}, ${s < 90 ? `${Math.max(1, s)}s` : `${Math.round(s / 60)}m`} left`;
}

async function uploadWithProgress({ file, name, title, workspaceId, skipAnalysis, normalize, onProgress }: UploadInput) {
  const chunkId = await uploadChunked(file, name, onProgress);
  return api.post<{ song: Song; job: Job }>("/uploads/chunked", { chunkId, title: title || undefined, workspaceId, skipAnalysis: !!skipAnalysis, normalize: !!normalize });
}

export function useUploadAudio() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: uploadWithProgress,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}
