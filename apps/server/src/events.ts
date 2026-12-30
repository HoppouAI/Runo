import { EventEmitter } from "node:events";
import type { Progress, QueueLane, QueueSnapshot, ServerEvent, User } from "@runo/shared";
import { currentUser } from "./auth/scope";

type Envelope = { event: ServerEvent; owner: string | null; to?: string[] };
type Listener = (event: ServerEvent) => void;

const maxOwners = 5000;
const maxCrowds = 500;

export class EventBus {
  private emitter = new EventEmitter();
  private jobOwners = new Map<string, string>();
  private crowds = new Map<string, () => string[]>();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  own(jobId: string, userId: string) {
    this.jobOwners.delete(jobId);
    this.jobOwners.set(jobId, userId);
    if (this.jobOwners.size > maxOwners) this.jobOwners.delete(this.jobOwners.keys().next().value as string);
  }

  gather(songId: string, crowd: () => string[]) {
    this.crowds.delete(songId);
    this.crowds.set(songId, crowd);
    if (this.crowds.size > maxCrowds) this.crowds.delete(this.crowds.keys().next().value as string);
  }

  hears(songId: string, userId: string) {
    return !!this.crowds.get(songId)?.().includes(userId);
  }

  emit(event: ServerEvent, to?: string[]) {
    const owner = currentUser()?.id ?? null;
    if (event.type === "job" && owner && !this.jobOwners.has(event.job.id)) this.own(event.job.id, owner);
    this.emitter.emit("event", { event, owner, to } satisfies Envelope);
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

  toast(level: "info" | "warning" | "error", message: string, title?: string) {
    this.emit({ type: "toast", level, message, title });
  }

  queueFor(user: User, queue: QueueSnapshot): QueueSnapshot {
    const mine = (jobId: string | null) => (jobId && this.jobOwners.get(jobId) === user.id ? jobId : null);
    const staff = user.role === "staff";
    const lane = (l: QueueLane): QueueLane => ({
      running: l.running ? { ...l.running, jobId: mine(l.running.jobId), where: staff ? l.running.where : "" } : null,
      also: l.also.map((r) => ({ ...r, jobId: mine(r.jobId), where: staff ? r.where : "" })),
      waiting: l.waiting.map((w) => ({ ...w, jobId: mine(w.jobId) })),
    });
    return { ...lane(queue), imports: lane(queue.imports), side: lane(queue.side), yue2: lane(queue.yue2) };
  }

  progressFor(user: User, progress: Progress | null) {
    return progress && this.jobOwners.get(progress.jobId) === user.id ? progress : null;
  }

  progressListFor(user: User, list: Progress[]) {
    return list.filter((p) => this.jobOwners.get(p.jobId) === user.id);
  }

  private viewFor(user: User, { event, owner, to }: Envelope): ServerEvent | null {
    if (to) return to.includes(user.id) ? event : null;
    const staff = user.role === "staff";
    switch (event.type) {
      case "engine":
      case "yue2":
      case "flash":
      case "maintenance":
        return event;
      case "download":
      case "log":
        return staff ? event : null;
      case "queue":
        return { type: "queue", queue: this.queueFor(user, event.queue) };
      case "progress": {
        const jobId = event.progress?.jobId ?? event.jobId;
        return jobId && this.jobOwners.get(jobId) === user.id ? event : null;
      }
      case "songStream":
        return owner === user.id || this.hears(event.stream.songId, user.id) ? event : null;
      case "toast":
        return owner === user.id || (owner === null && staff) ? event : null;
      default:
        return owner === user.id ? event : null;
    }
  }
}
