import { useEffect, useState } from "react";
import { create } from "zustand";
import { progressFraction, type Progress, type QueueLane, type QueueSnapshot } from "@opensuno/shared";

type Tracked = { progress: Progress; at: number };

type ProgressState = {
  jobs: Record<string, Tracked>;
  queue: QueueSnapshot | null;
  queueAt: number;
  synced: boolean;
  set: (progress: Progress | null, jobId?: string) => void;
  setQueue: (queue: QueueSnapshot) => void;
  seed: (progress: Progress[] | Progress | null, queue: QueueSnapshot | null) => void;
  reset: () => void;
};

export const useProgress = create<ProgressState>((set, get) => ({
  jobs: {},
  queue: null,
  queueAt: 0,
  synced: false,
  set: (progress, jobId) =>
    set((s) => {
      const jobs = { ...s.jobs };
      if (progress) jobs[progress.jobId] = { progress, at: Date.now() };
      else if (jobId) delete jobs[jobId];
      return { jobs, synced: true };
    }),
  setQueue: (queue) => set({ queue, queueAt: Date.now() }),
  seed: (progress, queue) => {
    const s = get();
    const list = Array.isArray(progress) ? progress : progress ? [progress] : [];
    if (!s.synced) set({ jobs: Object.fromEntries(list.map((p) => [p.jobId, { progress: p, at: Date.now() }])) });
    if (!s.queue && queue) set({ queue, queueAt: Date.now() });
  },
  reset: () => set({ jobs: {}, queue: null, queueAt: 0, synced: false }),
}));

export type JobEta =
  | { state: "running"; fraction: number; remaining: number; progress: Progress | null }
  | { state: "queued"; position: number; startsIn: number };

type Running = NonNullable<QueueLane["running"]>;

function runningEta(run: Running, queueAt: number, tracked: Tracked | null, now: number) {
  const elapsed = run.elapsed + (now - queueAt) / 1000;
  const p = tracked?.progress ?? null;
  if (run.phases.length === 0) {
    const fraction = p ? progressFraction(p) : 0;
    const fromEstimate = Math.max(0, run.estimate - elapsed);
    if (fraction < 0.05) return { remaining: fromEstimate, fraction };
    const trust = Math.min(1, fraction * 1.5);
    return { remaining: Math.max(0, trust * ((elapsed * (1 - fraction)) / fraction) + (1 - trust) * fromEstimate), fraction };
  }
  const index = Math.max(0, p ? run.phases.findIndex((ph) => ph.phase === p.phase) : 0);
  const current = run.phases[index];
  const later = run.phases.slice(index + 1).reduce((t, ph) => t + ph.estimate, 0);
  const inPhase = p && tracked ? p.phaseElapsed + (now - tracked.at) / 1000 : elapsed;
  const within = p && p.total > 0 ? Math.min(1, p.step / p.total) : null;
  let currentLeft = Math.max(0, (current?.estimate ?? 0) - inPhase);
  if (within !== null && current) {
    const byEstimate = current.estimate * (1 - within);
    if (within > 0.05) {
      const trust = Math.min(1, within * 1.5);
      currentLeft = trust * ((inPhase * (1 - within)) / within) + (1 - trust) * byEstimate;
    } else currentLeft = Math.max(byEstimate - inPhase * 0.5, 0);
  }
  const remaining = Math.max(0, currentLeft + later);
  const fraction = Math.min(0.99, elapsed / Math.max(1, elapsed + remaining));
  return { remaining, fraction };
}

function laneEta(jobId: string, lane: QueueLane, queueAt: number, jobs: Record<string, Tracked>, now: number): JobEta | null {
  const run = lane.running;
  const runTracked = run?.jobId ? (jobs[run.jobId] ?? null) : null;
  const current = run ? runningEta(run, queueAt, runTracked, now) : null;
  if (run && current && run.jobId === jobId) return { state: "running", fraction: current.fraction, remaining: current.remaining, progress: runTracked?.progress ?? null };
  let startsIn = current?.remaining ?? 0;
  for (const [i, entry] of lane.waiting.entries()) {
    if (entry.jobId === jobId) return { state: "queued", position: i + 1, startsIn };
    startsIn += entry.estimate;
  }
  return null;
}

export function jobEta(jobId: string, queue: QueueSnapshot | null, queueAt: number, jobs: Record<string, Tracked>, now: number): JobEta | null {
  if (!queue) return null;
  return laneEta(jobId, queue, queueAt, jobs, now) ?? laneEta(jobId, queue.imports, queueAt, jobs, now);
}

export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

export function useJobEta(jobId: string | null, active: boolean) {
  const queue = useProgress((s) => s.queue);
  const queueAt = useProgress((s) => s.queueAt);
  const jobs = useProgress((s) => s.jobs);
  const now = useNow(active && !!jobId);
  return jobId && active ? jobEta(jobId, queue, queueAt, jobs, now) : null;
}

export function etaText(seconds: number) {
  const s = Math.round(seconds);
  if (s <= 4) return "almost done";
  if (s < 180) return `${s}s remaining`;
  return `${Math.round(s / 60)}m remaining`;
}

export function waitText(seconds: number) {
  const s = Math.round(seconds);
  if (s < 5) return "starting soon";
  if (s < 180) return `starts in ${s}s`;
  return `starts in ${Math.round(s / 60)}m`;
}
