import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AssistState, DownloadItem, QwenAsrBody, RemoteModels } from "@runo/shared";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";

export const assistKeys = {
  state: ["assist", "state"] as const,
  remote: ["assist", "remote-models"] as const,
};

export function useAssistState() {
  const client = useQueryClient();
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type !== "download") return;
        if (!/^(assist:|whisper:|model:common\/qwen3-asr-)/.test(event.item.id)) return;
        client.setQueryData<AssistState>(assistKeys.state, (prev) => {
          if (!prev) return prev;
          const downloads = prev.downloads.some((d) => d.id === event.item.id)
            ? prev.downloads.map((d) => (d.id === event.item.id ? event.item : d))
            : [...prev.downloads, event.item];
          return { ...prev, downloads, downloading: downloads.some((d) => d.state === "downloading" || d.state === "pending") };
        });
        if (event.item.state === "done" || event.item.state === "error") void client.invalidateQueries({ queryKey: assistKeys.state });
      }),
    [client],
  );
  return useQuery({ queryKey: assistKeys.state, queryFn: () => api.get<AssistState>("/assist/models") });
}

export function useDownloadAssistModel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { model: string; quality: string }) => api.post<{ items: DownloadItem[] }>("/assist/models", body),
    onSuccess: () => void client.invalidateQueries({ queryKey: assistKeys.state }),
  });
}

export function useDownloadWhisperModel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { model: string }) => api.post<{ items: DownloadItem[] }>("/assist/whisper", body),
    onSuccess: () => void client.invalidateQueries({ queryKey: assistKeys.state }),
  });
}

export function useDownloadQwenAsr() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: QwenAsrBody) => api.post<{ items: DownloadItem[] }>("/assist/qwen-asr", body),
    onSuccess: () => void client.invalidateQueries({ queryKey: assistKeys.state }),
  });
}

export function useRemoteModels(target: "openai" | "whisper" | "agent" | "anthropic") {
  return useQuery({
    queryKey: [...assistKeys.remote, target],
    queryFn: () => api.get<RemoteModels>(`/assist/remote-models?target=${target}`),
    enabled: false,
    retry: false,
  });
}