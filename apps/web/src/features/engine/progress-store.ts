import { useEffect, useState } from "react";
import { create } from "zustand";
import { progressFraction, type Progress, type QueueSnapshot } from "@opensuno/shared";

type ProgressState = {
  progress: Progress | null;
  queue: QueueSnapshot | null;
  queueAt: number;
  synced: boolean;
  set: (progress: Progress | null) => void;
  setQueue: (queue: QueueSnapshot) => void;
  seed: (progress: Progress | null, queue: QueueSnapshot | null) => void;
  reset: () => void;
};

export const useProgress = create<ProgressState>((set, get) => ({
  progress: null,
  queue: null,
  queueAt: 0,
  synced: false,
  set: (progress) => set({ progress, synced: true }),
  setQueue: (queue) => set({ queue, queueAt: Date.now() }),
  seed: (progress, queue) => {
    const s = get();
    if (!s.synced) set({ progress });
    if (!s.queue) set({ queue, queueAt: Date.now() });
  },
  reset: () => set({ progress: null, queue: null, queueAt: 0, synced: false }),
}));

export type JobEta =
  | { state: "running"; fraction: number; remaining: number; progress: Progress | null }
  | { state: "queued"; position: number; startsIn: number };

function runningRemaining(queue: QueueSnapshot, queueAt: number, progress: Progress | null, now: number) {
  const run = queue.running;
  if (!run) return 0;
  const elapsed = run.elapsed + (now - queueAt) / 1000;
  const fraction = progress && progress.jobId === run.jobId ? progressFraction(progress) : 0;
  const fromEstimate = Math.max(0, run.estimate - elapsed);
  if (fraction < 0.05) return fromEstimate;
  const fromPace = (elapsed * (1 - fraction)) / fraction;
  const trust = Math.min(1, fraction * 1.5);
  return Math.max(0, trust * fromPace + (1 - trust) * fromEstimate);
}

export function jobEta(jobId: string, queue: QueueSnapshot | null, queueAt: number, progress: Progress | null, now: number): JobEta | null {
  if (!queue) return null;
  const remaining = runningRemaining(queue, queueAt, progress, now);
  if (queue.running?.jobId === jobId) {
    const fraction = progress && progress.jobId === jobId ? progressFraction(progress) : 0;
    return { state: "running", fraction, remaining, progress: progress?.jobId === jobId ? progress : null };
  }
  let startsIn = queue.running ? remaining : 0;
  for (const [i, entry] of queue.waiting.entries()) {
    if (entry.jobId === jobId) return { state: "queued", position: i + 1, startsIn };
    startsIn += entry.estimate;
  }
  return null;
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
  const progress = useProgress((s) => (jobId && s.progress?.jobId === jobId ? s.progress : null));
  const now = useNow(active && !!jobId);
  return jobId && active ? jobEta(jobId, queue, queueAt, progress, now) : null;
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
