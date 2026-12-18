import { FlashProps, FlashResult, Yue2JobStatus, type AceJobStatus, type FlashRequestInput } from "@runo/shared";
import { EngineError, pollRetries, UnreachableError } from "../client";
import { jobSocketUrl, watchJob } from "../job-socket";
import { boundaryFrom, parseMultipart } from "../multipart";

export type FlashTracks = { audio: Buffer; result: FlashResult; codes: number[] };

export type FlashWaitOptions = {
  signal?: AbortSignal;
  intervalMs?: number;
  onProgress?: (job: Yue2JobStatus) => void;
};

export class FlashClient {
  constructor(
    private base: string | (() => string),
    private headers: () => Record<string, string> = () => ({}),
  ) {}

  private async call(path: string, init?: RequestInit) {
    const base = typeof this.base === "string" ? this.base : this.base();
    try {
      return await fetch(`${base}${path}`, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...this.headers() } });
    } catch (err) {
      if (init?.signal?.aborted) throw err;
      throw new UnreachableError("Could not reach ACE Music Flash, check that it is still running");
    }
  }

  async health(signal?: AbortSignal) {
    const res = await this.call("/health", { signal });
    return res.ok;
  }

  async props(signal?: AbortSignal) {
    const res = await this.call("/props", { signal });
    if (!res.ok) throw new EngineError(`props failed: ${res.status}`, res.status);
    return FlashProps.parse(await res.json());
  }

  async submit(request: FlashRequestInput) {
    const res = await this.call("/synth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return ((await res.json()) as { id: string }).id;
  }

  async encode(pcm: Buffer, signal?: AbortSignal) {
    const res = await this.call("/encode", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array(pcm), signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Buffer.from(await res.arrayBuffer());
  }

  async dehiss(pcm: Buffer, strength: number, signal?: AbortSignal) {
    const res = await this.call(`/dehiss?strength=${strength}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array(pcm), signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Buffer.from(await res.arrayBuffer());
  }

  async tokenize(latent: Buffer, caption: string, lyrics: string, signal?: AbortSignal, spread = 0) {
    const head = Buffer.from(JSON.stringify({ caption, lyrics, ...(spread ? { spread } : {}) }));
    const size = Buffer.alloc(4);
    size.writeUInt32LE(head.length);
    const res = await this.call("/tokenize", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array(Buffer.concat([size, head, latent])), signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return ((await res.json()) as { codes: number[] }).codes ?? [];
  }

  async tokenizeClips(latents: Buffer[], caption: string, lyrics: string[], signal?: AbortSignal, spread = 0) {
    const clips = latents.map((l, i) => ({ frames: l.length / (128 * 4), lyrics: lyrics[i] ?? "" }));
    const head = Buffer.from(JSON.stringify({ caption, lyrics: lyrics[0] ?? "", clips, ...(spread ? { spread } : {}) }));
    const size = Buffer.alloc(4);
    size.writeUInt32LE(head.length);
    const res = await this.call("/tokenize", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array(Buffer.concat([size, head, ...latents])), signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return ((await res.json()) as { codes: number[] }).codes ?? [];
  }

  async describe(codes: number[], lyrics: string, signal?: AbortSignal) {
    const res = await this.call("/describe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ codes, lyrics }), signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return ((await res.json()) as { id: string }).id;
  }

  async resultJson<T>(id: string): Promise<T> {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}&result=1`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return (await res.json()) as T;
  }

  async status(id: string, signal?: AbortSignal) {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}`, { signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Yue2JobStatus.parse(await res.json());
  }

  async cancel(id: string) {
    await this.call(`/job?id=${encodeURIComponent(id)}&cancel=1`, { method: "POST" }).catch(() => undefined);
  }

  async wait(id: string, opts: FlashWaitOptions = {}): Promise<{ status: AceJobStatus; error: string }> {
    const interval = opts.intervalMs ?? 500;
    let last = "";
    let missed = 0;
    const seen = (job: Yue2JobStatus) => {
      const key = `${job.status}:${job.position ?? 0}:${job.progress.stage}:${job.progress.done}:${job.stream?.chunks ?? 0}:${job.abc.length}`;
      if (key === last) return;
      last = key;
      opts.onProgress?.(job);
    };
    const url = Object.keys(this.headers()).length ? null : jobSocketUrl(typeof this.base === "string" ? this.base : this.base(), "flash", id);
    if (url) {
      const end = await watchJob(url, { signal: opts.signal, onStatus: seen, cancel: () => this.cancel(id) });
      if (end) return end;
    }
    for (;;) {
      if (opts.signal?.aborted) {
        await this.cancel(id);
        return { status: "cancelled", error: "Cancelled" };
      }
      let job: Yue2JobStatus;
      try {
        job = await this.status(id, opts.signal);
        missed = 0;
      } catch (err) {
        if (opts.signal?.aborted || !(err instanceof UnreachableError) || ++missed > pollRetries) throw err;
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      if (job.status !== "running" && job.status !== "queued") return { status: job.status, error: job.error };
      seen(job);
      await new Promise((r) => setTimeout(r, interval));
    }
  }

  async chunk(id: string, index: number) {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}&chunk=${index}`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Buffer.from(await res.arrayBuffer());
  }

  async result(id: string): Promise<FlashTracks> {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}&result=1`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    const parts = parseMultipart(Buffer.from(await res.arrayBuffer()), boundaryFrom(res.headers.get("content-type") ?? ""));
    const audio = parts.find((p) => p.name === "audio");
    if (!audio) throw new EngineError("Flash returned no audio");
    const result = parts.find((p) => p.name === "result");
    const codes = parts.find((p) => p.name === "codes");
    return {
      audio: audio.body,
      result: FlashResult.parse(result ? JSON.parse(result.body.toString("utf8")) : {}),
      codes: codes ? (JSON.parse(codes.body.toString("utf8")) as number[]) : [],
    };
  }

  private async errorText(res: Response) {
    try {
      const data = (await res.json()) as { error?: string };
      return data.error ?? `flash ${res.status}`;
    } catch {
      return `flash ${res.status}`;
    }
  }
}
