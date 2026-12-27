import { ConnectorError } from "@runo/shared";
import { newId } from "../db/database";

const keepMs = 60 * 60 * 1000;
const maxRunning = 6;

type Task = { id: string; userId: string; label: string; stage: "running" | "done" | "failed" | "cancelled"; detail: string; progress: number; result: unknown; error: string; endedAt: number; stop: AbortController; ended: Promise<void> };
export type TaskWork = (signal: AbortSignal, tell: (detail: string, progress?: number) => void) => Promise<unknown>;

export class ConnectorTasks {
  private items = new Map<string, Task>();

  start(userId: string, label: string, work: TaskWork) {
    const now = Date.now();
    for (const task of this.items.values()) if (task.endedAt && now - task.endedAt > keepMs) this.items.delete(task.id);
    if ([...this.items.values()].filter((t) => t.userId === userId && !t.endedAt).length >= maxRunning) throw new ConnectorError("Too many things are running at once, wait for one to finish first");
    const task: Task = { id: `task_${newId()}`, userId, label, stage: "running", detail: "", progress: 0, result: null, error: "", endedAt: 0, stop: new AbortController(), ended: Promise.resolve() };
    const end = (patch: Partial<Task>) => Object.assign(task, task.endedAt ? {} : { ...patch, endedAt: Date.now() });
    task.ended = work(task.stop.signal, (detail, progress) => Object.assign(task, { detail, progress: progress ?? task.progress }))
      .then((result) => void end({ stage: "done", progress: 1, result }))
      .catch((err: unknown) => void end({ stage: "failed", error: err instanceof Error ? err.message : "That did not work" }));
    this.items.set(task.id, task);
    return task;
  }

  get(userId: string, id: string) {
    const task = this.items.get(id);
    return task?.userId === userId ? task : null;
  }

  running(userId: string) {
    return [...this.items.values()].filter((t) => t.userId === userId && !t.endedAt).map((t) => ({ id: t.id, label: t.label, stage: t.stage, detail: t.detail }));
  }

  cancel(userId: string, id: string) {
    const task = this.get(userId, id);
    if (!task || task.endedAt) return false;
    task.stop.abort();
    Object.assign(task, { stage: "cancelled", endedAt: Date.now() });
    return true;
  }
}
