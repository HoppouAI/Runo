import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReviseBodyInput, ReviseSession, ScoreRevision, Yue2PlanBody, Yue2ScoreMode, Yue2SongScore, Yue2SourceScore, Yue2Task } from "@opensuno/shared";
import { api } from "@/lib/api";

export const scoreKeys = {
  task: (id: string) => ["yue2", "task", id] as const,
  source: (songId: string, mode: Yue2ScoreMode) => ["yue2", "source", songId, mode] as const,
  song: (songId: string) => ["yue2", "song", songId] as const,
  session: (songId: string) => ["yue2", "session", songId] as const,
};

const live = (task: Yue2Task | null | undefined) => !!task && (task.state === "queued" || task.state === "running");

export function useScoreTask(id: string | null) {
  return useQuery({
    queryKey: scoreKeys.task(id ?? ""),
    queryFn: () => api.get<Yue2Task>(`/yue2/tasks/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (live(q.state.data) || !q.state.data ? 1000 : false),
  });
}

export function usePlanScore() {
  return useMutation({ mutationFn: (body: Yue2PlanBody) => api.post<Yue2Task>("/yue2/plan", body) });
}

export function useCancelTask() {
  return useMutation({ mutationFn: (id: string) => api.post<{ ok: boolean }>(`/yue2/tasks/${id}/cancel`) });
}

export function useSourceScore(songId: string | null, mode: Yue2ScoreMode) {
  return useQuery({
    queryKey: scoreKeys.source(songId ?? "", mode),
    queryFn: () => api.get<Yue2SourceScore>(`/yue2/sources/${songId}/score?mode=${mode}`),
    enabled: !!songId,
  });
}

export function useTranscribe(songId: string | null, mode: Yue2ScoreMode) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (force: boolean) => api.post<Yue2Task>(`/yue2/sources/${songId}/score`, { mode, force }),
    onSuccess: (task) => client.setQueryData<Yue2SourceScore>(scoreKeys.source(songId ?? "", mode), (prev) => (prev ? { ...prev, task } : prev)),
  });
}

export function useSongScore(songId: string | null) {
  return useQuery({
    queryKey: scoreKeys.song(songId ?? ""),
    queryFn: () => api.get<Yue2SongScore>(`/yue2/songs/${songId}/score`),
    enabled: !!songId,
    staleTime: 60_000,
  });
}

export function useReviseSession(songId: string | null) {
  return useQuery({
    queryKey: scoreKeys.session(songId ?? ""),
    queryFn: () => api.get<ReviseSession>(`/yue2/revisions/${songId}`),
    enabled: !!songId,
  });
}

export function useRevise(sessionSongId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ReviseBodyInput) => api.post<ScoreRevision>("/yue2/revisions", body),
    onSuccess: () => void client.invalidateQueries({ queryKey: scoreKeys.session(sessionSongId) }),
  });
}

export function useDropRevision(sessionSongId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/yue2/revisions/${id}`),
    onSuccess: () => void client.invalidateQueries({ queryKey: scoreKeys.session(sessionSongId) }),
  });
}

export function midiUrl(songId: string, mode: Yue2ScoreMode) {
  return `/api/yue2/sources/${songId}/midi?mode=${mode}`;
}

export function hasChords(abc: string) {
  return /"[A-G][^"]*"/.test(abc);
}

export function useTaskRunner(onDone: (task: Yue2Task) => void) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const task = useScoreTask(taskId);
  const cancel = useCancelTask();
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const state = task.data?.id === taskId ? task.data : null;
  useEffect(() => {
    if (!state || live(state)) return;
    setTaskId(null);
    done.current(state);
  }, [state]);
  return {
    task: state,
    running: !!taskId,
    follow: (next: Yue2Task) => setTaskId(next.id),
    cancel: () => taskId && cancel.mutate(taskId),
  };
}
