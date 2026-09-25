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

export type Transfer = { ratio: number; eta: number | null };

export type UploadInput = { file: Blob; name: string; title?: string; workspaceId: string; skipAnalysis?: boolean; onProgress?: (transfer: Transfer) => void };

export function transferText(t: Transfer) {
  const percent = `Uploading ${Math.round(t.ratio * 100)}%`;
  if (t.ratio >= 1) return "Finishing upload";
  if (t.eta === null) return percent;
  const s = Math.round(t.eta);
  return `${percent}, ${s < 90 ? `${Math.max(1, s)}s` : `${Math.round(s / 60)}m`} left`;
}

function uploadWithProgress({ file, name, title, workspaceId, skipAnalysis, onProgress }: UploadInput) {
  return new Promise<{ song: Song; job: Job }>((resolve, reject) => {
    const form = new FormData();
    form.append("file", file, name);
    if (title) form.append("title", title);
    form.append("workspaceId", workspaceId);
    if (skipAnalysis) form.append("skipAnalysis", "1");
    const started = performance.now();
    let speed = 0;
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const secs = (performance.now() - started) / 1000;
      if (secs > 0.3) speed = speed ? speed * 0.7 + (e.loaded / secs) * 0.3 : e.loaded / secs;
      onProgress?.({ ratio: e.loaded / e.total, eta: speed > 0 && secs > 1 ? (e.total - e.loaded) / speed : null });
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
