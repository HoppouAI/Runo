import type { QueueLane } from "@runo/shared";
import type { QueuedJob } from "./pipeline";
import type { QueueEta, Workload } from "./queue-eta";

type Running = { id: string; abort: AbortController; item: QueuedJob; startedAt: number };

export type SideLaneDeps = {
  run: (item: QueuedJob, signal: AbortSignal) => Promise<void>;
  done: (item: QueuedJob) => void;
  fail: (item: QueuedJob, cancelled: boolean, message: string) => void;
  as: <T>(item: QueuedJob, fn: () => T) => T;
  changed: () => void;
  workload: (item: QueuedJob) => Workload;
  eta: QueueEta;
};

export class SideLane {
  private queue: QueuedJob[] = [];
  private current: Running | null = null;

  constructor(private deps: SideLaneDeps) {}

  waiting(jobId: string) {
    return this.queue.find((q) => q.job.id === jobId);
  }

  running(jobId: string) {
    return this.current?.id === jobId ? this.current.item : undefined;
  }

  push(item: QueuedJob) {
    this.queue.push(item);
    this.deps.changed();
    void this.pump();
  }

  snapshot(): QueueLane {
    const r = this.current;
    const phases = r ? this.deps.eta.phases(this.deps.workload(r.item)) : [];
    const running = r ? { jobId: r.id, estimate: phases.reduce((t, p) => t + p.estimate, 0), elapsed: (Date.now() - r.startedAt) / 1000, phases, where: "" } : null;
    return { running, also: [], waiting: this.queue.map((q) => ({ jobId: q.job.id, estimate: this.deps.eta.estimate(this.deps.workload(q)) })) };
  }

  active() {
    return this.current !== null || this.queue.length > 0;
  }

  cancel(jobId: string) {
    const waiting = this.queue.findIndex((q) => q.job.id === jobId);
    if (waiting >= 0) {
      const [item] = this.queue.splice(waiting, 1) as [QueuedJob];
      this.deps.as(item, () => this.deps.fail(item, true, "Cancelled before it started"));
      this.deps.changed();
      return true;
    }
    if (this.current?.id !== jobId) return false;
    this.current.abort.abort();
    return true;
  }

  private async pump() {
    if (this.current) return;
    const item = this.queue.shift();
    if (!item) return;
    const abort = new AbortController();
    this.current = { id: item.job.id, abort, item, startedAt: Date.now() };
    this.deps.changed();
    await this.deps.as(item, async () => {
      try {
        await this.deps.run(item, abort.signal);
      } catch (err) {
        this.deps.fail(item, abort.signal.aborted, abort.signal.aborted ? "Cancelled" : err instanceof Error ? err.message : String(err));
      } finally {
        this.deps.done(item);
        this.current = null;
        this.deps.changed();
        void this.pump();
      }
    });
  }
}
