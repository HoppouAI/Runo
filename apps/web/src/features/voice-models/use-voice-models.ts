import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { voiceFiles, type Song, type VoiceConvertRequest, type VoiceModel, type VoiceModelList, type VoiceModelPatch } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked, type Transfer } from "@/lib/chunked-upload";
import { onServerEvent } from "@/lib/use-server-events";
import { jobKeys, songKeys } from "@/features/songs/use-songs";
import { useVoiceStore } from "./voice-store";

const key = ["voice-models"] as const;

export function useVoiceModels() {
  const client = useQueryClient();
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type === "engine" || (event.type === "download" && voiceFiles.some((f) => event.item.id === `model:${f.path}`) && event.item.state === "done")) void client.invalidateQueries({ queryKey: key });
      }),
    [client],
  );
  return useQuery({ queryKey: key, queryFn: () => api.get<VoiceModelList>("/voice-models") });
}

export function useConverterFiles() {
  const missing = useVoiceModels().data?.missing ?? [];
  return voiceFiles.filter((f) => missing.includes(f.path));
}

export function useVoiceModel(id: string | null) {
  const list = useVoiceModels();
  const voices = list.data?.voices ?? [];
  return voices.find((v) => v.id === id) ?? (voices.length === 1 ? voices[0] : null) ?? null;
}

async function uploadVoice({ file, index, onProgress }: { file: File; index?: File; onProgress?: (t: Transfer) => void }) {
  const chunkId = await uploadChunked(file, file.name, onProgress);
  const indexId = index && (await uploadChunked(index, index.name, onProgress));
  return api.post<VoiceModel>("/voice-models", { chunkId, indexId });
}

export function useVoiceMutations() {
  const client = useQueryClient();
  const refresh = () => void client.invalidateQueries({ queryKey: key });
  const upload = useMutation({ mutationFn: uploadVoice, onSuccess: refresh });
  const patch = useMutation({ mutationFn: ({ id, ...body }: VoiceModelPatch & { id: string }) => api.patch<VoiceModel>(`/voice-models/${id}`, body), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/voice-models/${id}`),
    onSuccess: (_data, id) => {
      const store = useVoiceStore.getState();
      if (store.voiceId === id) store.set({ voiceId: null });
      refresh();
    },
  });
  return { upload, patch, remove };
}

export function useConvertVoice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: VoiceConvertRequest) => api.post<{ song: Song; jobId: string }>("/voice-models/convert", body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
      void client.invalidateQueries({ queryKey: key });
    },
  });
}
