import { useEffect, useState } from "react";
import { create } from "zustand";
import { progressFraction, type Progress, type ProgressPhase, type QueueLane, type QueueSnapshot } from "@runo/shared";

export type Tracked = { progress: Progress; at: number };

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

export type ClipEta = { remaining: number; fraction: number };

export type JobEta =
  | { state: "running"; fraction: number; remaining: number; progress: Progress | null; clip: ClipEta | null }
  | { state: "queued"; position: number; startsIn: number };

type Running = NonNullable<QueueLane["running"]>;

const oncePhases: ProgressPhase[] = ["compose", "analyze", "save"];

export function splitClips(p: Progress | null | undefined) {
  return !!p && p.perClip && p.clips > 1 && p.phase !== "compose" && p.phase !== "analyze";
}

export type ClipRole = "waiting" | "active" | "saving";

export function clipRole(p: Progress, song: { id: string; status: string }): ClipRole {
  if (p.songId) {
    if (p.songId === song.id) return "active";
    return song.status === "queued" ? "waiting" : "saving";
  }
  return song.status === "queued" ? "waiting" : song.status === "finishing" ? "saving" : "active";
}

function perClipEta(run: Running, p: Progress, inPhase: number, clipElapsed: number) {
  const idx = Math.max(0, run.phases.findIndex((ph) => ph.phase === p.phase));
  let job = 0;
  let clip = 0;
  for (const [i, ph] of run.phases.entries()) {
    if (oncePhases.includes(ph.phase)) {
      const left = i === idx ? Math.max(0, ph.estimate - inPhase) : i > idx ? ph.estimate : 0;
      job += left;
      if (ph.phase === "save" && p.clip >= p.clips) {
        clip += left;
      }
      continue;
    }
    const share = ph.estimate / p.clips;
    let mine = i === idx ? Math.max(0, share - inPhase) : i > idx ? share : 0;
    const within = i === idx && p.total > 0 ? p.step / p.total : 0;
    if (within > 0.05) {
      const trust = Math.min(1, within * 1.5);
      mine = trust * Math.max(0, (Math.max(0.1, inPhase) * (1 - within)) / within) + (1 - trust) * mine;
    }
    clip += mine;
    job += mine + share * (p.clips - p.clip);
  }
  return { job, clip: { remaining: clip, fraction: Math.min(0.99, clipElapsed / Math.max(0.1, clipElapsed + clip)) } };
}

function phaseShare(p: Progress) {
  const own = Math.min(1, p.step / p.total);
  if (p.clips <= 1 || p.phase === "analyze") return own;
  const others = Object.values(p.side ?? {}).reduce((sum, s) => sum + (s.total > 0 ? Math.min(1, s.step / s.total) : 0), 0);
  return Math.min(1, (Math.max(0, p.clip - 1) + own + others) / p.clips);
}

function runningEta(run: Running, queueAt: number, tracked: Tracked | null, now: number): { remaining: number; elapsed: number; clip?: ClipEta } {
  const elapsed = run.elapsed + (now - queueAt) / 1000;
  const p = tracked?.progress ?? null;
  const since = tracked ? (now - tracked.at) / 1000 : 0;
  if (p && run.phases.length > 0 && splitClips(p)) {
    const r = perClipEta(run, p, p.phaseElapsed + since, p.clipElapsed + since);
    return { remaining: r.job, elapsed, clip: r.clip };
  }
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
  const within = p && p.total > 0 ? phaseShare(p) : null;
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
  let startsIn = 0;
  for (const run of [lane.running, ...(lane.also ?? [])]) {
    if (!run) continue;
    const runTracked = run.jobId ? (jobs[run.jobId] ?? null) : null;
    const raw = runningEta(run, queueAt, runTracked, now);
    const current = steady(run.jobId, raw, now);
    if (run.jobId === jobId) return { state: "running", fraction: current.fraction, remaining: current.remaining, progress: runTracked?.progress ?? null, clip: raw.clip ?? null };
    if (run === lane.running) startsIn = current.remaining;
  }
  const since = (now - queueAt) / 1000;
  for (const [i, entry] of lane.waiting.entries()) {
    if (entry.jobId === jobId) return { state: "queued", position: i + 1, startsIn: entry.wait === undefined ? startsIn : Math.max(0, entry.wait - since) };
    startsIn += entry.estimate;
  }
  return null;
}

export function jobEta(jobId: string, queue: QueueSnapshot | null, queueAt: number, jobs: Record<string, Tracked>, now: number): JobEta | null {
  if (!queue) return null;
  const lane = laneEta(jobId, queue, queueAt, jobs, now) ?? laneEta(jobId, queue.imports, queueAt, jobs, now) ?? laneEta(jobId, queue.side, queueAt, jobs, now) ?? laneEta(jobId, queue.yue2, queueAt, jobs, now);
  const tracked = jobs[jobId]?.progress;
  if (lane || !tracked || !Object.keys(tracked.side ?? {}).length) return lane;
  return { state: "running", fraction: progressFraction(tracked), remaining: 0, progress: tracked, clip: null };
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

const noJobs: Record<string, Tracked> = {};

export function useJobEta(jobId: string | null, active: boolean) {
  const on = active && !!jobId;
  const queue = useProgress((s) => (on ? s.queue : null));
  const queueAt = useProgress((s) => (on ? s.queueAt : 0));
  const jobs = useProgress((s) => (on ? s.jobs : noJobs));
  const now = useNow(on);
  return jobId && on ? jobEta(jobId, queue, queueAt, jobs, now) : null;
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
