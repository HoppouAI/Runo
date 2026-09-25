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
  const since = tracked ? (now - tracked.at) / 1000 : 0;
  if (run.phases.length === 0) {
    const fraction = p ? progressFraction(p) : 0;
    const fromEstimate = Math.max(0, run.estimate - elapsed);
    if (fraction < 0.05) return { remaining: fromEstimate, elapsed };
    const at = elapsed - since;
    const trust = Math.min(1, fraction * 1.5);
    return { remaining: Math.max(0, trust * ((at * (1 - fraction)) / fraction) - trust * since + (1 - trust) * fromEstimate), elapsed };
  }
  const found = p ? run.phases.findIndex((ph) => ph.phase === p.phase) : 0;
  const index = Math.max(0, found);
  const current = run.phases[index];
  const later = run.phases.slice(index + 1).reduce((t, ph) => t + ph.estimate, 0);
  const inPhase = p && tracked ? p.phaseElapsed + since : elapsed;
  // steps reset per clip on multi clip jobs so they dont say how much of the whole phase is done
  const within = p && p.total > 0 && p.clips <= 1 ? Math.min(1, p.step / p.total) : null;
  let currentLeft = Math.max(0, (current?.estimate ?? 0) - inPhase);
  if (within !== null && current && within > 0.05) {
    const atUpdate = inPhase - since;
    const trust = Math.min(1, within * 1.5);
    currentLeft = Math.max(0, trust * ((atUpdate * (1 - within)) / within) + (1 - trust) * current.estimate * (1 - within) - since);
  }
  return { remaining: Math.max(0, currentLeft + later), elapsed };
}

type Shown = { remaining: number; at: number; fraction: number };
const shown = new Map<string, Shown>();

// counts down on its own and only jumps back up when the real estimate is way off
function steady(jobId: string | null, raw: { remaining: number; elapsed: number }, now: number) {
  const prev = jobId ? shown.get(jobId) : undefined;
  if (prev && now < prev.at) return { remaining: prev.remaining + (prev.at - now) / 1000, fraction: prev.fraction };
  let remaining = raw.remaining;
  if (prev) {
    const expected = Math.max(0, prev.remaining - (now - prev.at) / 1000);
    const gap = raw.remaining - expected;
    remaining = gap > 0 && gap < Math.max(15, expected * 0.3) ? expected : raw.remaining;
  }
  const fraction = Math.max(prev?.fraction ?? 0, Math.min(0.99, raw.elapsed / Math.max(1, raw.elapsed + remaining)));
  if (jobId) {
    if (shown.size > 50) shown.clear();
    shown.set(jobId, { remaining, at: now, fraction });
  }
  return { remaining, fraction };
}

function laneEta(jobId: string, lane: QueueLane, queueAt: number, jobs: Record<string, Tracked>, now: number): JobEta | null {
  const run = lane.running;
  const runTracked = run?.jobId ? (jobs[run.jobId] ?? null) : null;
  const current = run ? steady(run.jobId, runningEta(run, queueAt, runTracked, now), now) : null;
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
