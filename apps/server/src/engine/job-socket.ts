import { Yue2JobStatus, type AceJobStatus } from "@runo/shared";

export type JobEnd = { status: AceJobStatus; error: string };

type WatchOptions = {
  signal?: AbortSignal;
  onStatus: (job: Yue2JobStatus) => void;
  cancel: () => Promise<void>;
};

export function jobSocketUrl(base: string, engine: string, id: string) {
  const m = /^(https?):\/\/([^/]+)\/(ace|yue2|flash)\/?$/.exec(base);
  if (!m) return null;
  return `${m[1] === "https" ? "wss" : "ws"}://${m[2]}/jobs/ws?engine=${engine}&id=${encodeURIComponent(id)}`;
}

export function watchJob(url: string, opts: WatchOptions): Promise<JobEnd | null> {
  return new Promise((resolve) => {
    let settled = false;
    let ws: WebSocket | null = null;
    const finish = (end: JobEnd | null) => {
      if (settled) return;
      settled = true;
      opts.signal?.removeEventListener("abort", abort);
      ws?.close();
      resolve(end);
    };
    const abort = () => {
      void opts.cancel();
      finish({ status: "cancelled", error: "Cancelled" });
    };
    if (opts.signal?.aborted) return abort();
    opts.signal?.addEventListener("abort", abort, { once: true });
    try {
      ws = new WebSocket(url);
    } catch {
      return finish(null);
    }
    ws.onmessage = (event) => {
      let raw: unknown;
      try {
        raw = JSON.parse(String(event.data));
      } catch {
        return finish(null);
      }
      const parsed = Yue2JobStatus.safeParse(raw);
      if (!parsed.success) return finish(null);
      const job = parsed.data;
      if (job.status === "queued" || job.status === "running") opts.onStatus(job);
      else finish({ status: job.status, error: job.error });
    };
    ws.onclose = () => finish(null);
  });
}
