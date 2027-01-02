import { withoutLyricCues, Yue2JobStatus, Yue2Props, Yue2Result, Yue2Transcription, type AceJobStatus, type NoteGrid, type Yue2RequestInput } from "@runo/shared";
import { EngineError } from "../client";
import { jobSocketUrl, watchJob } from "../job-socket";
import { boundaryFrom, parseMultipart, type MultipartPart } from "../multipart";

export type Yue2Progress = Yue2JobStatus["progress"];

const bare = (request: Yue2RequestInput) => withoutLyricCues(request, ["lyrics", "blend_lyrics"]);

export type Yue2WaitOptions = {
  signal?: AbortSignal;
  intervalMs?: number;
  onProgress?: (progress: Yue2Progress, job: Yue2JobStatus) => void;
};

export type Yue2Tracks = { audio: Buffer; audioType: string; latent: Buffer | null; result: Yue2Result };

function tracksFrom(parts: MultipartPart[], suffix: string): Yue2Tracks {
  const audio = parts.find((p) => p.name === `audio${suffix}`) ?? (suffix ? undefined : parts.find((p) => p.contentType.startsWith("audio/")));
  if (!audio) throw new EngineError("The engine returned no audio");
  const latent = parts.find((p) => p.name === `latent${suffix}`) ?? null;
  const resultPart = parts.find((p) => p.name === `result${suffix}`);
  const result = Yue2Result.parse(resultPart ? JSON.parse(resultPart.body.toString("utf8")) : {});
  return { audio: audio.body, audioType: audio.contentType, latent: latent ? latent.body : null, result };
}

export class Yue2Client {
  constructor(
    private base: string | (() => string),
    readonly transcriberModel: () => string = () => "",
  ) {}

  private get baseUrl() {
    return typeof this.base === "string" ? this.base : this.base();
  }

  async health(signal?: AbortSignal) {
    const res = await fetch(`${this.baseUrl}/health`, { signal });
    return res.ok;
  }

  async props(signal?: AbortSignal) {
    const res = await fetch(`${this.baseUrl}/props`, { signal });
    if (!res.ok) throw new EngineError(`props failed: ${res.status}`, res.status);
    return Yue2Props.parse(await res.json());
  }

  async submitSynth(request: Yue2RequestInput) {
    const res = await fetch(`${this.baseUrl}/synth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(bare(request)),
    });
    return this.readJobId(res);
  }

  async submitSynthBatch(request: Yue2RequestInput, seeds: number[]) {
    const res = await fetch(`${this.baseUrl}/synth`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...bare(request), stream: false, seeds }),
    });
    return this.readJobId(res);
  }

  async submitPlan(request: Yue2RequestInput) {
    const res = await fetch(`${this.baseUrl}/lm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...bare(request), stage: "plan" }),
    });
    return this.readJobId(res);
  }

  async resultPlan(id: string) {
    return Yue2Result.parse(await this.resultJson<unknown>(id));
  }

  async submitTranscribe(audio: Buffer, melodyOnly = true, model = "", grid: NoteGrid | null = null) {
    const form = new FormData();
    form.append("request", JSON.stringify({ melody_only: melodyOnly, ...(model ? { model } : {}), ...(grid ? { grid } : {}) }));
    form.append("audio", new Blob([new Uint8Array(audio)]), "source.mp3");
    const res = await fetch(`${this.baseUrl}/transcribe`, { method: "POST", body: form });
    return this.readJobId(res);
  }

  async submitTokenize(audio: Buffer, model = "") {
    const form = new FormData();
    if (model) form.append("model", model);
    form.append("audio", new Blob([new Uint8Array(audio)]), "source.mp3");
    const res = await fetch(`${this.baseUrl}/tokenize`, { method: "POST", body: form });
    return this.readJobId(res);
  }

  async submitVaeEncode(audio: Buffer) {
    const form = new FormData();
    form.append("request", "{}");
    form.append("audio", new Blob([new Uint8Array(audio)]), "source.flac");
    const res = await fetch(`${this.baseUrl}/vae`, { method: "POST", body: form });
    return this.readJobId(res);
  }

  async submitVaeDecode(latents: Buffer, request: { output_format?: string; mp3_bitrate?: number } = {}) {
    const form = new FormData();
    form.append("request", JSON.stringify(request));
    form.append("src_latents", new Blob([new Uint8Array(latents)]), "src.vae");
    const res = await fetch(`${this.baseUrl}/vae`, { method: "POST", body: form });
    return this.readJobId(res);
  }

  async status(id: string, signal?: AbortSignal): Promise<Yue2JobStatus> {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}`, { signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Yue2JobStatus.parse(await res.json());
  }

  async cancel(id: string) {
    try {
      await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&cancel=1`, { method: "POST" });
    } catch {
      return;
    }
  }

  async wait(id: string, opts: Yue2WaitOptions = {}): Promise<{ status: AceJobStatus; error: string }> {
    const interval = opts.intervalMs ?? 500;
    let last = "";
    const seen = (job: Yue2JobStatus) => {
      const key = `${job.status}:${job.progress.stage}:${job.progress.done}:${job.progress.total}:${job.stream?.chunks ?? 0}:${job.clips_done}`;
      if (key === last) return;
      last = key;
      opts.onProgress?.(job.progress, job);
    };
    const url = jobSocketUrl(this.baseUrl, "yue2", id);
    if (url) {
      const end = await watchJob(url, { signal: opts.signal, onStatus: seen, cancel: () => this.cancel(id) });
      if (end) return end;
    }
    for (;;) {
      if (opts.signal?.aborted) {
        await this.cancel(id);
        return { status: "cancelled", error: "Cancelled" };
      }
      const job = await this.status(id, opts.signal).catch((err: unknown) => {
        if (opts.signal?.aborted) return null;
        throw err;
      });
      if (!job) continue;
      if (job.status !== "running" && job.status !== "queued") return { status: job.status, error: job.error };
      seen(job);
      await new Promise((r) => setTimeout(r, interval));
    }
  }

  async chunk(id: string, index: number) {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&chunk=${index}`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Buffer.from(await res.arrayBuffer());
  }

  async resultRaw(id: string): Promise<{ body: Buffer; contentType: string }> {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&result=1`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "" };
  }

  async resultJson<T>(id: string): Promise<T> {
    const { body } = await this.resultRaw(id);
    return JSON.parse(body.toString("utf8")) as T;
  }

  async resultTranscription(id: string) {
    return Yue2Transcription.parse(await this.resultJson<unknown>(id));
  }

  async resultParts(id: string): Promise<MultipartPart[]> {
    const { body, contentType } = await this.resultRaw(id);
    return parseMultipart(body, boundaryFrom(contentType));
  }

  async resultTracks(id: string): Promise<Yue2Tracks> {
    return tracksFrom(await this.resultParts(id), "");
  }

  async resultClip(id: string, index: number): Promise<Yue2Tracks> {
    const res = await fetch(`${this.baseUrl}/job?id=${encodeURIComponent(id)}&clip=${index}`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    const body = Buffer.from(await res.arrayBuffer());
    return tracksFrom(parseMultipart(body, boundaryFrom(res.headers.get("content-type") ?? "")), "");
  }

  async resultBatch(id: string, clips: number): Promise<Yue2Tracks[]> {
    const parts = await this.resultParts(id);
    return Array.from({ length: clips }, (_, i) => tracksFrom(parts, `_${i}`));
  }

  private async readJobId(res: Response) {
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    const data = (await res.json()) as { id: string };
    return data.id;
  }

  private async errorText(res: Response) {
    try {
      const data = (await res.json()) as { error?: string };
      return data.error ?? `engine ${res.status}`;
    } catch {
      return `engine ${res.status}`;
    }
  }
}
