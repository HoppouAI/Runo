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
  p.step = done;
  p.total = p.clips;
  p.detail = p.clips > 1 ? `Decoding audio, clip ${Math.min(done + 1, p.clips)} of ${p.clips}` : "Decoding audio";
}

export class ProgressTracker {
  private current: Progress | null = null;
  private seeds: number[] = [];

  constructor(private events: EventBus) {}

  snapshot() {
    return this.current;
  }

  takeSeeds() {
    const seeds = this.seeds;
    this.seeds = [];
    return seeds;
  }

  begin(job: Job, steps: ProgressPhase[], clips: number, detail = "") {
    this.current = { jobId: job.id, label: job.label, steps, phase: steps[0] ?? "queued", detail, step: 0, total: 0, clip: 1, clips, startedAt: nowIso() };
    this.seeds = [];
    this.emit();
  }

  phase(jobId: string, phase: ProgressPhase, detail = "") {
    const p = this.current;
    if (!p || p.jobId !== jobId) return;
    if (p.phase === phase && p.detail === detail) return;
    this.current = { ...p, phase, detail, step: 0, total: 0 };
    this.emit();
  }

  stepTo(jobId: string, phase: ProgressPhase, detail: string, step: number, total: number) {
    const p = this.current;
    if (!p || p.jobId !== jobId) return;
    if (p.phase === phase && p.detail === detail && p.step === step && p.total === total) return;
    this.current = { ...p, phase, detail, step, total };
    this.emit();
  }

  clip(jobId: string, clip: number, detail?: string) {
    const p = this.current;
    if (!p || p.jobId !== jobId) return;
    this.current = { ...p, clip, detail: detail ?? (p.clips > 1 ? `Composing clip ${clip} of ${p.clips}` : p.detail), step: 0, total: 0 };
    this.emit();
  }

  end(jobId: string) {
    if (!this.current || this.current.jobId !== jobId) return;
    this.current = null;
    this.emit();
  }

  parseLine(line: string) {
    const p = this.current;
    if (!p) return;
    const seed = /\[Resolve-T\] seed=(\d+)/.exec(line);
    if (seed) this.seeds.push(Number(seed[1]));
    for (const rule of rules) {
      const m = rule.match.exec(line);
      if (!m) continue;
      if (rule.phase && !p.steps.includes(rule.phase)) return;
      const next: Progress = { ...p, phase: rule.phase ?? p.phase };
      rule.apply(next, m, p);
      this.current = next;
      this.emit();
      return;
    }
  }

  private emit() {
    this.events.emit({ type: "progress", progress: this.current });
  }
}
