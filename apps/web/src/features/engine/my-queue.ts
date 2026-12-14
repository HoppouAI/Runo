import type { QueueLane, QueueSnapshot } from "@runo/shared";
import { jobEta, useNow, useProgress, type Tracked } from "./progress-store";

export type MyQueue = { jobs: number; running: boolean; fraction: number; position: number; queued: number; doneIn: number };

const lanesOf = (q: QueueSnapshot): QueueLane[] => [q, q.imports, q.side, q.yue2];

function mineIn(queue: QueueSnapshot | null) {
  const ids = new Set<string>();
  if (!queue) return ids;
  for (const lane of lanesOf(queue)) {
    if (lane.running?.jobId) ids.add(lane.running.jobId);
    for (const r of lane.also ?? []) if (r.jobId) ids.add(r.jobId);
    for (const w of lane.waiting) if (w.jobId) ids.add(w.jobId);
  }
  return ids;
}

function estimateOf(queue: QueueSnapshot, id: string) {
  for (const lane of lanesOf(queue)) {
    const hit = lane.waiting.find((w) => w.jobId === id);
    if (hit) return hit.estimate;
  }
  return 0;
}

export function myQueue(queue: QueueSnapshot | null, queueAt: number, jobs: Record<string, Tracked>, now: number): MyQueue | null {
  if (!queue) return null;
  const out: MyQueue = { jobs: 0, running: false, fraction: 0, position: 0, queued: 0, doneIn: 0 };
  for (const id of mineIn(queue)) {
    const eta = jobEta(id, queue, queueAt, jobs, now);
    if (!eta) continue;
    out.jobs++;
    if (eta.state === "running") {
      out.running = true;
      out.fraction = Math.max(out.fraction, eta.fraction);
      out.doneIn = Math.max(out.doneIn, eta.remaining);
    } else {
      out.queued++;
      out.position = out.position ? Math.min(out.position, eta.position) : eta.position;
      out.doneIn = Math.max(out.doneIn, eta.startsIn + estimateOf(queue, id));
    }
  }
  return out.jobs ? out : null;
}

export function useMyQueue() {
  const queue = useProgress((s) => s.queue);
  const queueAt = useProgress((s) => s.queueAt);
  const jobs = useProgress((s) => s.jobs);
  const now = useNow(mineIn(queue).size > 0);
  const others = queue ? lanesOf(queue).reduce((n, l) => n + l.waiting.filter((w) => !w.jobId).length, 0) : 0;
  return { mine: myQueue(queue, queueAt, jobs, now), others };
}

export function shortTime(seconds: number) {
  const s = Math.round(seconds);
  if (s < 5) return "a few seconds";
  if (s < 90) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  return `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`;
}
