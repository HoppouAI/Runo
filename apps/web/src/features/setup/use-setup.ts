import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tierInfo, type DownloadItem, type HardwareInfo, type RunoFilesBody, type SetupPlan, type SetupPlanInput, type SetupState, type Settings } from "@runo/shared";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";

export const setupKeys = { state: ["setup", "state"] as const };
export const settingsKeys = { all: ["settings"] as const };

export function useSetupState() {
  const client = useQueryClient();
  useEffect(
    () =>
      onServerEvent((event) => {
        if (event.type !== "download") return;
        client.setQueryData<SetupState>(setupKeys.state, (prev) => {
          if (!prev) return prev;
          const downloads = prev.downloads.some((d) => d.id === event.item.id)
            ? prev.downloads.map((d) => (d.id === event.item.id ? event.item : d))
            : [...prev.downloads, event.item];
          return { ...prev, downloads, downloading: downloads.some((d) => d.state === "downloading" || d.state === "pending") };
        });
        if (event.item.state === "done" || event.item.state === "error") void client.invalidateQueries({ queryKey: setupKeys.state });
        if (event.item.state === "done") void client.invalidateQueries({ queryKey: ["engine"] });
      }),
    [client],
  );
  return useQuery({
    queryKey: setupKeys.state,
    queryFn: async () => {
      const prev = client.getQueryData<SetupState>(setupKeys.state);
      const next = await api.get<SetupState>("/setup/state");
      const finished = next.downloads.some((d) => d.state === "done" && prev?.downloads.some((p) => p.id === d.id && p.state !== "done"));
      if (finished) void client.invalidateQueries({ queryKey: ["engine"] });
      return next;
    },
    refetchInterval: (query) => (query.state.data?.downloading ? 2000 : false),
  });
}

export function useHardware(enabled = true) {
  return useQuery({ queryKey: ["setup", "hardware"], queryFn: () => api.get<HardwareInfo>("/setup/hardware"), enabled, staleTime: 60_000, retry: false });
}

export function useSettings() {
  return useQuery({ queryKey: settingsKeys.all, queryFn: () => api.get<Settings>("/settings") });
}

export function useModelEngine() {
  const settings = useSettings();
  return tierInfo[settings.data?.modelTier ?? "fast"].engine;
}

export function useScoreEngine() {
  const engine = useModelEngine();
  return engine === "yue2" || engine === "flash";
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => api.put<Settings>("/settings", patch),
    onSuccess: (data, patch) => {
      client.setQueryData(settingsKeys.all, data);
      if (Object.keys(patch).some((k) => k.startsWith("discord") || k === "loginRequired" || k === "loginName")) void client.invalidateQueries({ queryKey: ["auth"] });
    },
  });
}

export function useSiteIcon() {
  const client = useQueryClient();
  const done = (data: Settings) => {
    client.setQueryData(settingsKeys.all, data);
    void client.invalidateQueries({ queryKey: ["auth"] });
  };
  const upload = useMutation({ mutationFn: (file: File) => api.put<Settings>("/settings/site-icon", file), onSuccess: done });
  const remove = useMutation({ mutationFn: () => api.del<Settings>("/settings/site-icon"), onSuccess: done });
  return { upload, remove };
}

export function useStartPlan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (plan: SetupPlanInput) => api.post<{ items: DownloadItem[] }>("/setup/plan", plan),
    onSuccess: (res) => {
      client.setQueryData<SetupState>(setupKeys.state, (prev) => (prev ? { ...prev, downloads: res.items, downloading: res.items.some((d) => d.state === "pending" || d.state === "downloading") } : prev));
      void client.invalidateQueries({ queryKey: setupKeys.state });
      void client.invalidateQueries({ queryKey: settingsKeys.all });
    },
  });
}

export function useRetryDownloads() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ items: DownloadItem[] }>("/setup/retry"),
    onSuccess: () => void client.invalidateQueries({ queryKey: setupKeys.state }),
  });
}

export function useCancelDownloads() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ items: DownloadItem[] }>("/setup/cancel"),
    onSuccess: () => void client.invalidateQueries({ queryKey: setupKeys.state }),
  });
}

export function useFinishSetup() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ ready: SetupState["ready"]; engineInstalled: boolean }>("/setup/finish"),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["engine"] });
      void client.invalidateQueries({ queryKey: setupKeys.state });
    },
  });
}

export function useDownloadFiles() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (files: RunoFilesBody["files"]) => api.post<{ items: DownloadItem[] }>("/setup/files", { files }),
    onSuccess: () => void client.invalidateQueries({ queryKey: setupKeys.state }),
  });
}

export function useDownloadLyricsAligner() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ items: DownloadItem[] }>("/setup/lyrics-aligner"),
    onSuccess: () => void client.invalidateQueries({ queryKey: setupKeys.state }),
  });
}

export function useDownloadModels() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { tiers?: SetupPlan["tiers"]; lm?: SetupPlan["lm"]; modelQuality?: SetupPlan["modelQuality"]; lmQuality?: SetupPlan["lmQuality"] }) => api.post<{ items: DownloadItem[] }>("/setup/models", body),
    onSuccess: () => void client.invalidateQueries({ queryKey: setupKeys.state }),
  });
}
