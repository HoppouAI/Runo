import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { isFullSong, toSongSummary, type CreateRequestInput, type DescribeResult, type SeparateRequest, type Job, type LyricsTranscript, type Progress, type QueueSnapshot, type Song, type SongPage, type SongPatch, type SongQuery, type SongSummary, type Workspace } from "@runo/shared";
import { api, qs } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import { eventsLive } from "@/lib/event-health";
import { useProgress } from "@/features/engine/progress-store";

export const songKeys = {
  all: ["songs"] as const,
  list: (query: Partial<SongQuery>) => ["songs", "list", query] as const,
  detail: (id: string) => ["songs", "detail", id] as const,
};

export const jobKeys = { all: ["jobs"] as const };
export const workspaceKeys = { all: ["workspaces"] as const };

export type SongDetail = { song: Song; parent: SongSummary | null; children: SongSummary[] };

const settled = new Set<Song["status"]>(["done", "failed", "cancelled"]);
const busy = (items: SongSummary[]) => items.some((s) => !settled.has(s.status));
const fallbackPoll = (active: boolean) => (active && !eventsLive() ? 3000 : false);
const songsUrl = (query: Partial<SongQuery>) => `/songs${qs(query as Record<string, string | number | boolean | undefined>)}`;

export function useSongs(query: Partial<SongQuery>, enabled = true) {
  return useQuery({
    queryKey: songKeys.list(query),
    queryFn: () => api.get<SongPage>(songsUrl(query)),
    placeholderData: (prev) => prev,
    enabled,
    refetchInterval: (q) => fallbackPoll(busy(q.state.data?.items ?? [])),
  });
}

export function useSongFeed(query: Partial<SongQuery>) {
  return useInfiniteQuery({
    queryKey: ["songs", "feed", query] as const,
    queryFn: ({ pageParam }) => api.get<SongPage>(songsUrl({ ...query, page: pageParam })),
    initialPageParam: query.page ?? 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => fallbackPoll(!!q.state.data?.pages.some((p) => busy(p.items))),
  });
}

const membership = ["deletedAt", "liked", "disliked", "workspaceId", "kind", "instrumental"] as const;

function refreshLists() {
  void queryClient.invalidateQueries({ queryKey: ["songs", "list"] });
  void queryClient.invalidateQueries({ queryKey: ["songs", "feed"] });
  void queryClient.invalidateQueries({ queryKey: ["playlists"] });
}

function patchCachedPages(edit: (page: SongPage) => SongPage) {
  queryClient.setQueriesData<SongPage>({ queryKey: ["songs", "list"] }, (d) => (d ? edit(d) : d));
  queryClient.setQueriesData<InfiniteData<SongPage>>({ queryKey: ["songs", "feed"] }, (d) => {
    if (!d) return d;
    const pages = d.pages.map(edit);
    return pages.some((p, i) => p !== d.pages[i]) ? { ...d, pages } : d;
  });
}

export function applySongEvent(song: Song) {
  const summary = toSongSummary(song);
  let found = false;
  let moved = false;
  patchCachedPages((page) => {
    const i = page.items.findIndex((s) => s.id === song.id);
    const prev = page.items[i];
    if (!prev) return page;
    found = true;
    if (membership.some((k) => prev[k] !== summary[k])) moved = true;
    const items = page.items.slice();
    items[i] = summary;
    return { ...page, items };
  });
  queryClient.setQueryData<SongDetail>(songKeys.detail(song.id), (d) => (d ? { ...d, song } : d));
  if (song.parentId) {
    const parent = queryClient.getQueryData<SongDetail>(songKeys.detail(song.parentId));
    if (parent?.children.some((c) => c.id === song.id)) queryClient.setQueryData<SongDetail>(songKeys.detail(song.parentId), { ...parent, children: parent.children.map((c) => (c.id === song.id ? summary : c)) });
    else if (parent) void queryClient.invalidateQueries({ queryKey: songKeys.detail(song.parentId) });
  }
  if (!found || moved) refreshLists();
}

export function applySongRemoved(id: string) {
  patchCachedPages((page) => (page.items.some((s) => s.id === id) ? { ...page, items: page.items.filter((s) => s.id !== id), total: Math.max(0, page.total - 1) } : page));
  queryClient.removeQueries({ queryKey: songKeys.detail(id) });
  void queryClient.invalidateQueries({ queryKey: ["playlists"] });
}

export function useSong(id: string | null) {
  return useQuery({
    queryKey: songKeys.detail(id ?? ""),
    queryFn: () => api.get<SongDetail>(`/songs/${id}`),
    enabled: !!id,
  });
}

export function useSongTempo(id: string | null) {
  return useQuery({
    queryKey: [...songKeys.detail(id ?? ""), "tempo"],
    queryFn: () => api.get<{ bpm: number }>(`/songs/${id}/tempo`),
    enabled: !!id,
  });
}

export async function loadSong(song: SongSummary | Song): Promise<Song> {
  if (isFullSong(song)) return song;
  const detail = await queryClient.fetchQuery({ queryKey: songKeys.detail(song.id), queryFn: () => api.get<SongDetail>(`/songs/${song.id}`), staleTime: 10_000 });
  return detail.song;
}

export function useFullSong(song: SongSummary | Song | null | undefined, enabled = true): Song | null {
  const full = song && isFullSong(song) ? song : null;
  const detail = useQuery({
    queryKey: songKeys.detail(song?.id ?? ""),
    queryFn: () => api.get<SongDetail>(`/songs/${song?.id}`),
    enabled: enabled && !!song && !full,
  });
  return full ?? detail.data?.song ?? null;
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
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SongPatch }) => api.patch<Song>(`/songs/${id}`, patch),
    onSuccess: (song) => applySongEvent(song),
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

export function useCancelSong() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, songId }: { jobId: string; songId: string }) => api.post(`/jobs/${jobId}/songs/${songId}/cancel`),
    onSuccess: () => void client.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

export function useCancelJob() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/jobs/${id}/cancel`),
    onSuccess: () => void client.invalidateQueries({ queryKey: jobKeys.all }),
  });
}
