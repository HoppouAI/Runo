import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DownloadItem, LoraList, LoraMergeRequest, LoraMergeResult, LoraPatch } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked, type Transfer } from "@/lib/chunked-upload";
import { onServerEvent } from "@/lib/use-server-events";
import { useSetupState } from "@/features/setup/use-setup";
import { useCreateStore } from "@/features/create/create-store";

export const loraKeys = { all: ["loras"] as const };

export function useLoras() {
  const client = useQueryClient();
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type === "engine") void client.invalidateQueries({ queryKey: loraKeys.all });
        if (event.type === "download" && event.item.id.startsWith("lora:") && event.item.state === "done") void client.invalidateQueries({ queryKey: loraKeys.all });
      }),
    [client],
  );
  return useQuery({ queryKey: loraKeys.all, queryFn: () => api.get<LoraList>("/loras") });
}

export function useLoraDownloads(): DownloadItem[] {
  const setup = useSetupState();
  return (setup.data?.downloads ?? []).filter((d) => d.id.startsWith("lora:") && (d.state === "pending" || d.state === "downloading" || d.state === "error"));
}

async function uploadFile({ file, onProgress }: { file: File; onProgress?: (t: Transfer) => void }) {
  const chunkId = await uploadChunked(file, file.name, onProgress);
  return api.post<LoraList & { ids: string[] }>(`/loras/upload?chunk=${encodeURIComponent(chunkId)}`);
}

export function useLoraMutations() {
  const client = useQueryClient();
  const invalidate = () => void client.invalidateQueries({ queryKey: loraKeys.all });
  const rescan = useMutation({ mutationFn: () => api.post<LoraList>("/loras/rescan"), onSuccess: (data) => client.setQueryData(loraKeys.all, data) });
  const upload = useMutation({ mutationFn: uploadFile, onSuccess: invalidate });
  const fetchLora = useMutation({ mutationFn: (source: string) => api.post<{ items: DownloadItem[] }>("/loras/fetch", { source }), onSuccess: () => void client.invalidateQueries({ queryKey: ["setup", "state"] }) });
  const patch = useMutation({ mutationFn: ({ id, ...body }: LoraPatch & { id: string }) => api.patch(`/loras/${encodeURIComponent(id)}`, body), onSuccess: invalidate });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/loras/${encodeURIComponent(id)}`),
    onSuccess: (_data, id) => {
      const create = useCreateStore.getState();
      if (create.lora?.id === id) create.set({ lora: null });
      if (create.ditLora?.id === id) create.set({ ditLora: null });
      return invalidate();
    },
  });
  const merge = useMutation({ mutationFn: (body: LoraMergeRequest) => api.post<LoraMergeResult & LoraList>("/loras/merge", body), onSuccess: invalidate });
  return { rescan, upload, fetchLora, patch, remove, merge };
}

export function useMergeAvailable() {
  return useQuery({ queryKey: ["loras", "merge"], queryFn: () => api.get<{ available: boolean }>("/loras/merge"), staleTime: 60_000 });
}
