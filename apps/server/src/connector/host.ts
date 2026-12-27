import type { Context, Hono } from "hono";
import { ConnectorError, songIdPattern, type User } from "@runo/shared";
import type { AppContext } from "../context";
import type { ConnectorLinks, Link } from "./links";
import type { ConnectorTasks, TaskWork } from "./tasks";

const passed = ["x-forwarded-for", "cf-connecting-ip", "cf-ray"];
const answerWithinMs = 45_000;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type StillRunning = { task: string; status: "running"; next: string };
export type HostParts = { ctx: AppContext; api: Hono; tasks: ConnectorTasks; links: ConnectorLinks };

export class Host {
  constructor(
    readonly parts: HostParts,
    readonly user: User,
    readonly base: string,
    private headers: Record<string, string>,
    readonly signal: AbortSignal,
    private tell: (message: string, progress: number) => void,
  ) {}

  static headersOf(c: Context, base: string) {
    const url = new URL(base);
    const headers: Record<string, string> = { "x-forwarded-host": url.host, "x-forwarded-proto": url.protocol.replace(":", "") };
    for (const name of passed) {
      const value = c.req.header(name);
      if (value) headers[name] = value;
    }
    return headers;
  }

  get ctx() {
    return this.parts.ctx;
  }

  async api<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, signal: AbortSignal = this.signal): Promise<T> {
    const res = await this.parts.api.request(path, { method, headers: { ...this.headers, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body), signal });
    const text = await res.text();
    if (res.ok) return (text ? JSON.parse(text) : null) as T;
    let message = text;
    try {
      message = (JSON.parse(text) as { error?: string }).error ?? text;
    } catch {
      message = text;
    }
    throw new ConnectorError(res.status >= 500 && res.status !== 503 && res.status !== 501 ? message || "Runo hit an error" : message || `That was refused (${res.status})`);
  }

  progress(message: string, progress: number) {
    this.tell(message, progress);
  }

  link(does: Link["does"], path: string, name: string, hours = 24) {
    const token = this.parts.links.make({ user: this.user.id, does, path }, hours);
    return `${this.base}/mcp/files/${token}/${encodeURIComponent(name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "file")}`;
  }

  audioLink(songId: string, title: string, format: "mp3" | "wav" = "mp3", download = false) {
    return this.link("media", `/songs/${songId}.${format}${download ? "?download=1" : ""}`, `${title}.${format}`);
  }

  async settle<T>(label: string, work: (host: Host, tell: (detail: string, progress?: number) => void) => Promise<T>): Promise<T | StillRunning> {
    const run: TaskWork = (signal, tell) => work(new Host(this.parts, this.user, this.base, this.headers, signal, tell), tell);
    const task = this.parts.tasks.start(this.user.id, label, run);
    const until = Date.now() + answerWithinMs;
    while (!task.endedAt && Date.now() < until && !this.signal.aborted) {
      await Promise.race([task.ended, nap(1500)]);
      if (!task.endedAt) this.progress(task.detail || label, task.progress);
    }
    if (task.stage === "failed") throw new ConnectorError(task.error);
    if (task.endedAt) return task.result as T;
    return { task: task.id, status: "running", next: "Still working. Call wait_for with this id to get the result." };
  }
}

export function idIn(value: string, what = "id") {
  if (!songIdPattern.test(value)) throw new ConnectorError(`That ${what} is not valid`);
  return value;
}
