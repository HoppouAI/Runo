import type { Job, Progress, ProgressPhase } from "@opensuno/shared";
import type { EventBus } from "../events";
import { nowIso } from "../db/database";

const loadNames: Record<string, string> = {
  DiT: "Loading the sound model",
  TextEncoder: "Loading the text encoder",
  CondEncoder: "Loading the condition encoder",
  Tokenizer: "Loading the audio codec",
  Detokenizer: "Loading the audio codec",
  LM: "Loading the composer",
  Qwen3: "Loading the composer",
};

type Rule = { match: RegExp; phase?: ProgressPhase; apply: (p: Progress, m: RegExpExecArray, prev: Progress) => void };

const rules: Rule[] = [
  { match: /^\[Load\] (\w+) backend/, apply: (p, m) => void (p.detail = loadNames[m[1] ?? ""] ?? "Loading models") },
  { match: /^\[VAE\] Backend:/, apply: (p) => void (p.detail = "Loading the audio codec") },
  { match: /^\[LM-Generate\] mode=\w+ lyrics=(\w+)/, phase: "compose", apply: (p, m) => reset(p, m[1] === "generate" ? "Writing lyrics and planning the song" : "Planning the song") },
  { match: /^\[LM-Phase1\] Step (\d+)/, phase: "compose", apply: (p, m) => void (p.step = Number(m[1])) },
  { match: /^\[LM-Phase2\] max_tokens: (\d+)/, phase: "compose", apply: (p, m) => reset(p, "Composing the music", Math.max(0, Number(m[1]) - 100)) },
  { match: /^\[LM-Phase2\] Step (\d+),/, phase: "compose", apply: (p, m) => void (p.step = Math.min(Number(m[1]), p.total || Number(m[1]))) },
  { match: /^\[LM-Phase2\] Decode/, phase: "compose", apply: (p) => void (p.step = p.total) },
  { match: /^\[(Encode-Src|FSQ-Roundtrip)\]/, phase: "encode", apply: (p) => reset(p, "Reading the source audio") },
  { match: /^\[Encode-Text/, apply: (p) => reset(p, "Reading the prompt") },
  { match: /^\[Init-Noise\] Starting: .*steps=(\d+)/, phase: "render", apply: (p, m) => reset(p, "Rendering audio", Number(m[1])) },
  { match: /^\[DiT\] Step (\d+)\/(\d+)/, phase: "render", apply: (p, m) => stepOf(p, Number(m[1]), Number(m[2])) },
  { match: /^\[DiT-Generate\] Total/, phase: "render", apply: (p) => void (p.step = p.total) },
  { match: /^\[VAE\] Tiled decode: /, phase: "decode", apply: (p, _m, prev) => decodeClip(p, prev.phase === "decode" ? prev.step : 0) },
  { match: /^\[VAE-Decode Batch(\d+)\] Decode:/, phase: "decode", apply: (p, m) => decodeClip(p, Number(m[1]) + 1) },
  { match: /^\[(Tok\] Tokenized|Understand)/, phase: "analyze", apply: (p) => reset(p, "Listening for lyrics, tempo and key") },
];

function reset(p: Progress, detail: string, total = 0) {
  p.detail = detail;
  p.step = 0;
  p.total = total;
}

function stepOf(p: Progress, step: number, total: number) {
  p.step = step;
  p.total = total;
  p.detail = `Rendering audio, step ${step} of ${total}`;
}

function decodeClip(p: Progress, done: number) {
  if (p.perClip) return reset(p, "Decoding audio");
  p.step = done;
  p.total = p.clips;
  p.detail = p.clips > 1 ? `Decoding audio, clip ${Math.min(done + 1, p.clips)} of ${p.clips}` : "Decoding audio";
}

type Timing = { phaseAt: number; durations: Partial<Record<ProgressPhase, number>> };

export class ProgressTracker {
  private jobs = new Map<string, Progress>();
  private timing = new Map<string, Timing>();
  private seeds: number[] = [];

  constructor(private events: EventBus) {}

  snapshot(): Progress[] {
    return [...this.jobs.values()].map((p) => this.withElapsed(p));
  }

  anyIn(phase: ProgressPhase) {
    return [...this.jobs.values()].some((p) => p.phase === phase);
  }

  get(jobId: string) {
    return this.jobs.get(jobId) ?? null;
  }

  takeSeeds() {
    const seeds = this.seeds;
    this.seeds = [];
    return seeds;
  }

  durations(jobId: string): Partial<Record<ProgressPhase, number>> {
    const t = this.timing.get(jobId);
    const p = this.jobs.get(jobId);
    if (!t || !p) return {};
    const out = { ...t.durations };
    out[p.phase] = (out[p.phase] ?? 0) + (Date.now() - t.phaseAt) / 1000;
    return out;
  }

  begin(job: Job, steps: ProgressPhase[], clips: number, detail = "", perClip = false) {
    const phase = steps[0] ?? "queued";
    this.timing.set(job.id, { phaseAt: Date.now(), durations: this.timing.get(job.id)?.durations ?? {} });
    this.seeds = [];
    this.put({ jobId: job.id, label: job.label, steps, phase, detail, step: 0, total: 0, clip: 1, clips, startedAt: nowIso(), phaseElapsed: 0, perClip });
  }

  phase(jobId: string, phase: ProgressPhase, detail = "") {
    const p = this.jobs.get(jobId);
    if (!p || (p.phase === phase && p.detail === detail)) return;
    this.put({ ...p, phase, detail, step: 0, total: 0 });
  }

  stepTo(jobId: string, phase: ProgressPhase, detail: string, step: number, total: number) {
    const p = this.jobs.get(jobId);
    if (!p || (p.phase === phase && p.detail === detail && p.step === step && p.total === total)) return;
    this.put({ ...p, phase, detail, step, total });
  }

  clip(jobId: string, clip: number, detail?: string) {
    const p = this.jobs.get(jobId);
    if (!p) return;
    this.put({ ...p, clip, detail: detail ?? (p.clips > 1 ? `Composing clip ${clip} of ${p.clips}` : p.detail), step: 0, total: 0 });
  }

  end(jobId: string) {
    this.timing.delete(jobId);
    if (!this.jobs.delete(jobId)) return;
    this.events.emit({ type: "progress", progress: null, jobId });
  }

  parseLine(line: string) {
    if (this.jobs.size === 0) return;
    const seed = /\[Resolve-T\] seed=(\d+)/.exec(line);
    if (seed) this.seeds.push(Number(seed[1]));
    for (const rule of rules) {
      const m = rule.match.exec(line);
      if (!m) continue;
      const p = this.target(rule.phase);
      if (!p) return;
      const next: Progress = { ...p, phase: rule.phase ?? p.phase };
      rule.apply(next, m, p);
      this.put(next);
      return;
    }
  }

  private target(phase?: ProgressPhase) {
    const all = [...this.jobs.values()].reverse();
    if (!phase) return all[0] ?? null;
    return all.find((p) => p.phase === phase) ?? all.find((p) => p.steps.includes(phase)) ?? null;
  }

  private put(next: Progress) {
    const prev = this.jobs.get(next.jobId);
    const t = this.timing.get(next.jobId);
    if (t && prev && prev.phase !== next.phase) {
      const now = Date.now();
      t.durations[prev.phase] = (t.durations[prev.phase] ?? 0) + (now - t.phaseAt) / 1000;
      t.phaseAt = now;
    }
    this.jobs.set(next.jobId, next);
    this.events.emit({ type: "progress", progress: this.withElapsed(next), jobId: next.jobId });
  }

  private withElapsed(p: Progress): Progress {
    const t = this.timing.get(p.jobId);
    return { ...p, phaseElapsed: t ? (t.durations[p.phase] ?? 0) + (Date.now() - t.phaseAt) / 1000 : 0 };
  }
}
