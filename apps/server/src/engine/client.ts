import { AceProps, withoutLyricCues, type AceJobStatus, type AceRequestInput } from "@runo/shared";
import { boundaryFrom, pairTracks, parseMultipart, type MultipartPart, type TrackResult } from "./multipart";

const lyricFields = ["lyrics", "source_lyrics", "flow_edit_source_lyrics"] as const;

export class EngineError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

export class UnreachableError extends EngineError {}

export const serverDown = (err: unknown) => err instanceof UnreachableError || (err instanceof EngineError && (err.status === 502 || err.status === 503));

export const pollRetries = 6;

export type AudioParts = {
  audio?: Buffer;
  srcLatents?: Buffer;
  refAudio?: Buffer;
  refLatents?: Buffer;
};

export type EngineJobState = {
  status: AceJobStatus;
  v?: number;
  phase?: string;
  detail?: string;
  step?: number;
  total?: number;
  seeds?: number[];
  live?: number[];
};

export type WaitOptions = {
  signal?: AbortSignal;
  intervalMs?: number;
  onProgress?: (state: EngineJobState) => void;
};

export class AceClient {
  constructor(
    private base: () => string,
    private vae: () => string = () => "",
    private key: () => string = () => "",
    private extra: () => Record<string, string> = () => ({}),
    private spare: () => string = () => "",
  ) {}

  private async call(path: string, init?: RequestInit) {
    try {
      const key = this.key();
      return await fetch(`${this.base()}${path}`, key ? { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...this.extra(), authorization: `Bearer ${key}` } } : init);
    } catch (err) {
      if (init?.signal?.aborted) throw err;
      throw new UnreachableError("Could not reach the engine, check that it is still running");
    }
  }

  async health(signal?: AbortSignal) {
    const res = await this.call("/health", { signal });
    return res.ok;
  }

  async props(signal?: AbortSignal) {
    const res = await this.call("/props", { signal });
    if (!res.ok) throw new EngineError(`props failed: ${res.status}`, res.status);
    return AceProps.parse(await res.json());
  }

  submitLm(request: AceRequestInput | AceRequestInput[]) {
    return this.submitJson("/lm", request);
  }

  submitSynth(request: AceRequestInput | AceRequestInput[], parts?: AudioParts) {
    if (!parts || Object.values(parts).every((v) => !v)) return this.submitJson("/synth", Array.isArray(request) ? request.map((r) => this.withVae(r)) : this.withVae(request));
    if (Array.isArray(request)) throw new EngineError("multipart synth takes a single request");
    return this.submitForm("/synth", this.withVae(request), parts);
  }

  submitUnderstand(parts: AudioParts, request: AceRequestInput = {}) {
    return this.submitForm("/understand", this.withVae(request), parts);
  }

  submitVae(parts: AudioParts, request: AceRequestInput = {}) {
    return this.submitForm("/vae", this.withVae(request), parts);
  }

  async submitAlign(latent: Buffer, request: unknown) {
    const form = new FormData();
    form.append("request", JSON.stringify(withoutLyricCues(request, lyricFields)));
    form.append("src_latents", new Blob([new Uint8Array(latent)]), "src.vae");
    const res = await this.call("/align", { method: "POST", body: form });
    return this.readJobId(res);
  }

  async submitSeparate(audio: Buffer, request: object) {
    const form = new FormData();
    const spare = this.spare();
    form.append("request", JSON.stringify(spare ? { ...request, spare } : request));
    form.append("audio", new Blob([new Uint8Array(audio)]), "src.wav");
    const res = await this.call("/separate", { method: "POST", body: form });
    return this.readJobId(res);
  }

  async status(id: string, signal?: AbortSignal): Promise<AceJobStatus> {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}`, { signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    const data = (await res.json()) as { status: AceJobStatus };
    return data.status;
  }

  async state(id: string, since?: number, signal?: AbortSignal): Promise<EngineJobState> {
    const wait = since === undefined ? "" : `&since=${since}`;
    const res = await this.call(`/job?id=${encodeURIComponent(id)}${wait}`, { signal });
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return (await res.json()) as EngineJobState;
  }

  async cancel(id: string) {
    try {
      await this.call(`/job?id=${encodeURIComponent(id)}&cancel=1`, { method: "POST" });
    } catch {
      return;
    }
  }

  async wait(id: string, opts: WaitOptions = {}): Promise<AceJobStatus> {
    const interval = opts.intervalMs ?? 500;
    let since: number | undefined;
    let missed = 0;
    for (;;) {
      if (opts.signal?.aborted) {
        await this.cancel(id);
        return "cancelled";
      }
      let state: EngineJobState;
      try {
        state = await this.state(id, since, opts.signal);
        missed = 0;
      } catch (err) {
        if (opts.signal?.aborted) {
          await this.cancel(id);
          return "cancelled";
        }
        if (!(err instanceof UnreachableError) || ++missed > pollRetries) throw err;
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      if (state.v !== undefined && state.v !== since) opts.onProgress?.(state);
      if (state.status !== "running") return state.status;
      if (state.v !== undefined) since = state.v;
      else await new Promise((r) => setTimeout(r, interval));
    }
  }

  async liveStem(id: string, output: number, from: number): Promise<Buffer> {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}&live=${output}&from=${from}`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return Buffer.from(await res.arrayBuffer());
  }

  async resultRaw(id: string): Promise<{ body: Buffer; contentType: string }> {
    const res = await this.call(`/job?id=${encodeURIComponent(id)}&result=1`);
    if (!res.ok) throw new EngineError(await this.errorText(res), res.status);
    return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "" };
  }

  async resultJson<T>(id: string): Promise<T> {
    const { body } = await this.resultRaw(id);
    return JSON.parse(body.toString("utf8")) as T;
  }

  async resultParts(id: string): Promise<MultipartPart[]> {
    const { body, contentType } = await this.resultRaw(id);
    return parseMultipart(body, boundaryFrom(contentType));
  }

  async resultTracks(id: string): Promise<TrackResult[]> {
    return pairTracks(await this.resultParts(id));
  }

  private withVae(request: AceRequestInput): AceRequestInput {
    const vae = request.vae_model || this.vae();
    return vae ? { ...request, vae_model: vae, vae } : request;
  }

  private async submitJson(path: string, request: unknown) {
    const res = await this.call(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(withoutLyricCues(request, lyricFields)),
    });
    return this.readJobId(res);
  }

  private async submitForm(path: string, request: AceRequestInput, parts: AudioParts) {
    const form = new FormData();
    form.append("request", JSON.stringify(withoutLyricCues(request, lyricFields)));
    if (parts.srcLatents) form.append("src_latents", new Blob([new Uint8Array(parts.srcLatents)]), "src.vae");
    else if (parts.audio) form.append("audio", new Blob([new Uint8Array(parts.audio)]), "src.wav");
    if (parts.refLatents) form.append("ref_latents", new Blob([new Uint8Array(parts.refLatents)]), "ref.vae");
    else if (parts.refAudio) form.append("ref_audio", new Blob([new Uint8Array(parts.refAudio)]), "ref.wav");
    const res = await this.call(path, { method: "POST", body: form });
    return this.readJobId(res);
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
