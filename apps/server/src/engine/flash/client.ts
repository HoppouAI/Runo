import { FlashProps, FlashResult, Yue2JobStatus, type AceJobStatus, type FlashRequestInput } from "@runo/shared";
import { EngineError } from "../client";
import { boundaryFrom, parseMultipart } from "../multipart";

export type FlashTracks = { audio: Buffer; result: FlashResult; codes: number[] };

export type FlashWaitOptions = {
  signal?: AbortSignal;
  intervalMs?: number;
  onProgress?: (job: Yue2JobStatus) => void;
};

export class FlashClient {
  constructor(private baseUrl: string) {}

  async health(signal?: AbortSignal) {
    const res = await fetch(`${this.baseUrl}/health`, { signal });
    return res.ok;
  }

  async props(signal?: AbortSignal) {
    const res = await fetch(`${this.baseUrl}/props`, { signal });
    if (!res.ok) throw new EngineError(`props failed: ${res.status}`, res.status);
    return FlashProps.parse(await res.json());
  }

  async submit(request: FlashRequestInput) {
    const res = await fetch(`${this.baseUrl}/synth`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request) });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return ((await res.json()) as { id: string }).id;
  }

  async status(id: string, signal?: AbortSignal) {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}`, { signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Yue2JobStatus.parse(await res.json());
  }

  async cancel(id: string) {
    await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&cancel=1`, { method: "POST" }).catch(() => undefined);
  }

  async wait(id: string, opts: FlashWaitOptions = {}): Promise<{ status: AceJobStatus; error: string }> {
    const interval = opts.intervalMs ?? 500;
    let last = "";
    for (;;) {
      if (opts.signal?.aborted) {
        await this.cancel(id);
        return { status: "cancelled", error: "Cancelled" };
      }
      const job = await this.status(id, opts.signal);
      if (job.status !== "running") return { status: job.status, error: job.error };
      const key = `${job.progress.stage}:${job.progress.done}:${job.stream?.chunks ?? 0}:${job.abc.length}`;
      if (key !== last) {
        last = key;
        opts.onProgress?.(job);
      }
      await new Promise((r) => setTimeout(r, interval));
    }
  }

  async chunk(id: string, index: number) {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&chunk=${index}`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Buffer.from(await res.arrayBuffer());
  }

  async result(id: string): Promise<FlashTracks> {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&result=1`);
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
