import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Job, PeaksDetail, Song } from "@opensuno/shared";
import { ApiError } from "@/lib/api";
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

export type UploadInput = { file: Blob; name: string; title?: string; workspaceId: string; onProgress?: (ratio: number) => void };

function uploadWithProgress({ file, name, title, workspaceId, onProgress }: UploadInput) {
  return new Promise<{ song: Song; job: Job }>((resolve, reject) => {
    const form = new FormData();
    form.append("file", file, name);
    if (title) form.append("title", title);
    form.append("workspaceId", workspaceId);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new ApiError(0, "The upload failed, check that the server is running"));
    xhr.onload = () => {
      let data: { error?: string; song?: Song; job?: Job } = {};
      try {
        data = JSON.parse(xhr.responseText) as typeof data;
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.song && data.job) resolve({ song: data.song, job: data.job });
      else reject(new ApiError(xhr.status, data.error ?? xhr.statusText));
    };
    xhr.send(form);
  });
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
