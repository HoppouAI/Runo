import { EventEmitter } from "node:events";
import type { Progress, QueueSnapshot, ServerEvent, User } from "@opensuno/shared";
import { currentUser } from "./auth/scope";

type Envelope = { event: ServerEvent; owner: string | null };
type Listener = (event: ServerEvent) => void;

const maxOwners = 5000;

export class EventBus {
  private emitter = new EventEmitter();
  private jobOwners = new Map<string, string>();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  own(jobId: string, userId: string) {
    this.jobOwners.delete(jobId);
    this.jobOwners.set(jobId, userId);
    if (this.jobOwners.size > maxOwners) this.jobOwners.delete(this.jobOwners.keys().next().value as string);
  }

  emit(event: ServerEvent) {
    const owner = currentUser()?.id ?? null;
    if (event.type === "job" && owner && !this.jobOwners.has(event.job.id)) this.own(event.job.id, owner);
    this.emitter.emit("event", { event, owner } satisfies Envelope);
  }

  subscribe(user: User, listener: Listener) {
    const handler = (env: Envelope) => {
      const event = this.viewFor(user, env);
      if (event) listener(event);
    };
    this.emitter.on("event", handler);
    return () => {
      this.emitter.off("event", handler);
    };
  }

  toast(level: "info" | "error", message: string) {
    this.emit({ type: "toast", level, message });
  }

  queueFor(user: User, queue: QueueSnapshot): QueueSnapshot {
    const mine = (jobId: string | null) => (jobId && this.jobOwners.get(jobId) === user.id ? jobId : null);
    return {
      running: queue.running ? { ...queue.running, jobId: mine(queue.running.jobId) } : null,
      waiting: queue.waiting.map((w) => ({ ...w, jobId: mine(w.jobId) })),
    };
  }

  progressFor(user: User, progress: Progress | null) {
    return progress && this.jobOwners.get(progress.jobId) === user.id ? progress : null;
  }

  private viewFor(user: User, { event, owner }: Envelope): ServerEvent | null {
    const staff = user.role === "staff";
    switch (event.type) {
      case "engine":
      case "yue2":
        return event;
      case "download":
      case "log":
        return staff ? event : null;
      case "queue":
        return { type: "queue", queue: this.queueFor(user, event.queue) };
      case "progress":
        if (!event.progress) return event;
        return this.progressFor(user, event.progress) ? event : null;
      case "toast":
        return owner === user.id || (owner === null && staff) ? event : null;
      default:
        return owner === user.id ? event : null;
    }
  }
}
