import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateRequestInput, DescribeResult, SeparateRequest, Job, LyricsTranscript, Progress, QueueSnapshot, Song, SongPage, SongPatch, SongQuery, Workspace } from "@opensuno/shared";
import { api, qs } from "@/lib/api";
import { useProgress } from "@/features/engine/progress-store";

export const songKeys = {
  all: ["songs"] as const,
  list: (query: Partial<SongQuery>) => ["songs", "list", query] as const,
  detail: (id: string) => ["songs", "detail", id] as const,
};

export const jobKeys = { all: ["jobs"] as const };
export const workspaceKeys = { all: ["workspaces"] as const };

export type SongDetail = { song: Song; parent: Song | null; children: Song[] };

const settled = new Set<Song["status"]>(["done", "failed", "cancelled"]);

export function useSongs(query: Partial<SongQuery>) {
  return useQuery({
    queryKey: songKeys.list(query),
    queryFn: () => api.get<SongPage>(`/songs${qs(query as Record<string, string | number | boolean | undefined>)}`),
    placeholderData: (prev) => prev,
    refetchInterval: (q) => (q.state.data?.items.some((s) => !settled.has(s.status)) ? 3000 : false),
  });
}

export function useSongFeed(query: Partial<SongQuery>) {
  return useInfiniteQuery({
    queryKey: ["songs", "feed", query] as const,
    queryFn: ({ pageParam }) => api.get<SongPage>(`/songs${qs({ ...(query as Record<string, string | number | boolean | undefined>), page: pageParam })}`),
    initialPageParam: query.page ?? 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.pages.some((p) => p.items.some((s) => !settled.has(s.status))) ? 3000 : false),
  });
}

export function useSong(id: string | null) {
  return useQuery({
    queryKey: songKeys.detail(id ?? ""),
    queryFn: () => api.get<SongDetail>(`/songs/${id}`),
    enabled: !!id,
  });
}

export function useJobs() {
  return useQuery({
    queryKey: jobKeys.all,
    queryFn: async () => {
      const data = await api.get<{ active: Job[]; recent: Job[]; progress: Progress[]; queue: QueueSnapshot }>("/jobs");
      useProgress.getState().seed(data.progress, data.queue);
      return data;
    },
  });
}

export function useWorkspaces() {
  return useQuery({
    queryKey: workspaceKeys.all,
    queryFn: () => api.get<Workspace[]>("/workspaces"),
  });
}

export function useWorkspaceMutations() {
  const client = useQueryClient();
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: workspaceKeys.all });
    void client.invalidateQueries({ queryKey: songKeys.all });
  };
  const create = useMutation({ mutationFn: (name: string) => api.post<Workspace>("/workspaces", { name }), onSuccess: invalidate });
  const patch = useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; archived?: boolean }) => api.patch<Workspace>(`/workspaces/${id}`, body),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.del(`/workspaces/${id}`), onSuccess: invalidate });
  return { create, patch, remove };
}

export function useSeparate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<SeparateRequest> & Pick<SeparateRequest, "mode"> }) => api.post<{ job: Job; songs: Song[] }>(`/songs/${id}/separate`, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useCreate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRequestInput) => api.post<{ job: Job; songs: Song[] }>("/create", body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
      void client.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });
}

export function usePatchSong() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SongPatch }) => api.patch<Song>(`/songs/${id}`, patch),
    onSuccess: () => void client.invalidateQueries({ queryKey: songKeys.all }),
  });
}

export function useTranscribeSong() {
  return useMutation({
    mutationFn: (id: string) => api.post<LyricsTranscript>(`/songs/${id}/transcribe`),
  });
}

export function useReencodeSong() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ job: Job }>(`/songs/${id}/reencode`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: songKeys.all });
      void client.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

export function useDescribeSong() {
  return useMutation({
    mutationFn: (id: string) => api.post<DescribeResult>(`/songs/${id}/describe`),
  });
}

export function useSongAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "trash" | "restore" | "delete" }) => {
      if (action === "trash") return api.del(`/songs/${id}`);
      if (action === "restore") return api.post(`/songs/${id}/restore`);
      return api.del(`/songs/${id}/permanent`);
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: songKeys.all }),
  });
}

export function useCancelJob() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/jobs/${id}/cancel`),
    onSuccess: () => void client.invalidateQueries({ queryKey: jobKeys.all }),
  });
}
