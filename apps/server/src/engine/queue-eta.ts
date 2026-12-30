import type { PhaseEstimate, ProgressPhase } from "@runo/shared";
import type { Db, Row } from "../db/database";
import type { Plan } from "./plan";

const phaseKey = "phase-eta";
const legacyKey = "queue-eta";

export type Workload = {
  phases: ProgressPhase[];
  kind: string;
  model: string;
  lm: string;
  vae: string;
  analyzer: string;
  steps: number;
  clips: number;
  seconds: number;
  sourceSeconds: number;
};

type Stat = { rate: number; n: number };
type Store = { rates: Record<string, Stat>; lengths: Record<string, Stat> };

const fallbackRate: Record<ProgressPhase, number> = { queued: 0, compose: 0.15, encode: 0.03, analyze: 0.2, render: 0.12, decode: 0.04, save: 1.5 };

function units(phase: ProgressPhase, w: Workload) {
  const song = Math.max(5, w.seconds) * Math.max(1, w.clips);
  const source = Math.max(5, w.sourceSeconds || w.seconds);
  if (phase === "compose" || phase === "render" || phase === "decode") return song;
  if (phase === "encode" || phase === "analyze") return source;
  if (phase === "save") return Math.max(1, w.clips);
  return 0;
}

function keys(phase: ProgressPhase, w: Workload) {
  if (phase === "compose") return [`compose|${w.lm}`, "compose"];
  if (phase === "encode" && /^(separate|voice)\|/.test(w.model)) return [`encode|${w.kind}|${w.vae}`];
  if (phase === "encode") return [`encode|${w.kind}|${w.vae}`, `encode|${w.vae}`, "encode"];
  if (phase === "analyze") return [`analyze|${w.kind}|${w.analyzer}`, `analyze|${w.analyzer}`, "analyze"];
  if (phase === "render") return [`render|${w.model}|${w.steps}`, `render|${w.model}`, "render"];
  if (phase === "decode") return [`decode|${w.vae}`, "decode"];
  return [phase];
}

export function planWorkload(plan: Plan, extra: { vae: string; lm: string; sourceSeconds: number }): Workload {
  const phases: ProgressPhase[] = plan.engine === "flash" ? (plan.kind === "cover" ? ["analyze", "compose", "render", "save"] : ["compose", "render", "save"]) : plan.engine === "yue2" ? (plan.kind === "cover" ? ["analyze", "compose", "render", "decode", "save"] : ["compose", "render", "decode", "save"]) : plan.needsLm ? ["compose", "render", "decode", "save"] : ["encode", "render", "decode", "save"];
  return {
    phases,
    kind: plan.kind,
    model: String(plan.base.synth_model || `${plan.engine}:${plan.tier}`),
    lm: String(plan.base.lm_model || plan.tier),
    vae: extra.vae || "default",
    analyzer: "",
    steps: Number(plan.base.inference_steps ?? 0),
    clips: plan.clips,
    seconds: Number(plan.base.duration ?? 0),
    sourceSeconds: extra.sourceSeconds,
  };
}

export class QueueEta {
  private store: Store = { rates: {}, lengths: {} };
  private legacy: Record<string, number> = {};

  constructor(private db: Db) {
    this.store = { ...this.store, ...this.read<Store>(phaseKey) };
    this.legacy = this.read<Record<string, number>>(legacyKey) ?? {};
  }

  phases(w: Workload): PhaseEstimate[] {
    const seconds = w.seconds || this.typicalLength(w);
    const work = { ...w, seconds };
    const known = w.phases.some((p) => keys(p, work).some((k) => this.store.rates[k]));
    const raw = w.phases.map((phase) => ({ phase, estimate: this.rate(phase, work) * units(phase, work) }));
    const legacy = this.legacy.all;
    if (known || !legacy) return raw.map((r) => ({ ...r, estimate: Math.round(r.estimate) }));
    const total = raw.reduce((t, r) => t + r.estimate, 0) || 1;
    return raw.map((r) => ({ ...r, estimate: Math.round((r.estimate / total) * legacy) }));
  }

  estimate(w: Workload) {
    return this.phases(w).reduce((t, p) => t + p.estimate, 0);
  }

  knows(w: Workload) {
    return !!this.store.rates[`render|${w.model}`];
  }

  record(w: Workload, durations: Partial<Record<ProgressPhase, number>>, actualSeconds: number) {
    if (actualSeconds > 0) this.bump(this.store.lengths, `${w.model}|${w.kind}`, actualSeconds, false);
    const work = { ...w, seconds: actualSeconds || w.seconds || this.typicalLength(w) };
    for (const [phase, secs] of Object.entries(durations) as [ProgressPhase, number][]) {
      const u = units(phase, work);
      if (!u || !(secs > 0.2) || !Number.isFinite(secs)) continue;
      for (const key of keys(phase, work)) this.bump(this.store.rates, key, secs / u, true);
    }
    this.write();
  }

  private typicalLength(w: Workload) {
    return this.store.lengths[`${w.model}|${w.kind}`]?.rate ?? (w.sourceSeconds || 120);
  }

  private rate(phase: ProgressPhase, w: Workload) {
    for (const key of keys(phase, w)) {
      const stat = this.store.rates[key];
      if (stat) return stat.rate;
    }
    return fallbackRate[phase];
  }

  private bump(table: Record<string, Stat>, key: string, sample: number, guard: boolean) {
    const prev = table[key];
    if (!prev) {
      table[key] = { rate: sample, n: 1 };
      return;
    }
    const clamped = guard && prev.n >= 3 ? Math.min(prev.rate * 4, Math.max(prev.rate / 4, sample)) : sample;
    const weight = Math.max(0.15, 1 / (prev.n + 1));
    table[key] = { rate: prev.rate * (1 - weight) + clamped * weight, n: Math.min(prev.n + 1, 1000) };
  }

  private read<T>(key: string): T | null {
    try {
      const row = this.db.prepare("SELECT value FROM settings WHERE key = $key").get({ key }) as Row | undefined;
      return row ? (JSON.parse(String(row.value)) as T) : null;
    } catch {
      return null;
    }
  }

  private write() {
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES ($key, $value) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run({ key: phaseKey, value: JSON.stringify(this.store) });
  }
}
