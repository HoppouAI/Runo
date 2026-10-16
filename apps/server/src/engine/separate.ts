import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { autoParts, dryTrack, megaSilentPeak, megaStems, megaTrack, restTrack, sepModels, stemLabel, type SepModel, type SepPart, type SeparateRequest } from "@opensuno/shared";
import { config } from "../config";

export type SepStep = { model: string; input: string; keep: Record<string, string> };
export type SepOutput = { track: string; label: string; from: string[] };
export type SeparationPlan = { steps: SepStep[]; outputs: SepOutput[]; dropSilent: boolean; minPeak?: number; models: SepModel[]; summary: string };

export function missingSepModels(models: SepModel[]) {
  return models.filter((m) => !existsSync(resolve(config.modelsDir, sepModels[m])));
}

const multiStems: Partial<Record<SepPart, string>> = { drums: "drums", bass: "bass", guitar: "guitar", piano: "piano", other: "other" };

class Chain {
  steps: SepStep[] = [];
  outputs: SepOutput[] = [];
  models = new Set<SepModel>();
  private made = new Set<string>(["mix"]);

  run(model: SepModel, input: string, keep: Record<string, string>) {
    const want = Object.fromEntries(Object.entries(keep).filter(([, buf]) => !this.made.has(buf)));
    if (Object.keys(want).length === 0) return;
    const same = this.steps.find((s) => s.model === sepModels[model] && s.input === input);
    if (same) Object.assign(same.keep, want);
    else this.steps.push({ model: sepModels[model], input, keep: want });
    for (const buf of Object.values(want)) this.made.add(buf);
    this.models.add(model);
  }

  vocals(keepInst = false) {
    this.run("vocals", "mix", keepInst ? { Vocals: "v", Instrumental: "inst" } : { Vocals: "v" });
    return "v";
  }

  multi(stem: string) {
    this.run("multi", "mix", { [stem]: `m_${stem}` });
    return `m_${stem}`;
  }

  lead(from: string) {
    this.run("karaoke", from, { Vocals: `${from}_lead` });
    return `${from}_lead`;
  }

  backing(from: string) {
    this.run("karaoke", from, { Instrumental: `${from}_back` });
    return `${from}_back`;
  }

  dry(from: string) {
    this.run("dereverb", from, { noreverb: `${from}_dry` });
    return `${from}_dry`;
  }

  reverb(from: string) {
    this.run("dereverb", from, { reverb: `${from}_rev` });
    return `${from}_rev`;
  }

  out(track: string, from: string[]) {
    this.outputs.push({ track, label: stemLabel(track), from });
  }
}

function partBuffer(c: Chain, part: SepPart, vocalSource: () => string) {
  if (part === "vocals") return vocalSource();
  if (part === "lead_vocal") return c.lead(vocalSource());
  if (part === "backing_vocals") return c.backing(vocalSource());
  if (part === "instrumental") {
    c.vocals(true);
    return "inst";
  }
  return c.multi(multiStems[part] ?? "other");
}

export function planSeparation(req: SeparateRequest): SeparationPlan {
  const c = new Chain();
  if (req.mode === "mega") {
    c.run("mega", "mix", Object.fromEntries(megaStems.map((s) => [s, `g_${s}`])));
    for (const s of megaStems) c.out(megaTrack(s), [`g_${s}`]);
    return { steps: c.steps, outputs: c.outputs, dropSilent: true, minPeak: megaSilentPeak, models: [...c.models], summary: "Mega split" };
  }
  if (req.mode === "split") {
    const t = req.target;
    let buf: string;
    if (t === "reverb") buf = c.reverb(c.vocals());
    else if (t === "dry_vocals") buf = c.dry(c.vocals());
    else if (t === "vocals") buf = c.vocals(true);
    else buf = partBuffer(c, t, () => c.vocals());
    c.out(t, [buf]);
    c.out(restTrack(t), t === "vocals" ? ["inst"] : ["mix", buf]);
    return { steps: c.steps, outputs: c.outputs, dropSilent: false, models: [...c.models], summary: stemLabel(t) };
  }

  const parts = req.mode === "auto" ? autoParts : [...new Set(req.parts)];
  const vocalSource = req.mode === "auto" ? () => c.multi("vocals") : () => c.vocals();
  const firstVocal = parts.find((p) => p === "vocals" || p === "lead_vocal" || p === "backing_vocals");
  for (const part of parts) {
    const buf = partBuffer(c, part, vocalSource);
    const vocal = part === "vocals" || part === "lead_vocal" || part === "backing_vocals";
    if (req.dry && vocal) {
      c.out(dryTrack(part), [c.dry(buf)]);
      if (part === firstVocal) c.out("reverb", [c.reverb(buf)]);
    } else c.out(part, [buf]);
  }
  const summary = req.mode === "auto" ? "Auto split" : `${c.outputs.length} stems`;
  return { steps: c.steps, outputs: c.outputs, dropSilent: req.mode === "auto", models: [...c.models], summary };
}

export function sepEngineRequest(plan: SeparationPlan) {
  return {
    steps: plan.steps,
    outputs: plan.outputs.map((o) => ({ name: o.track, from: o.from })),
    overlap: 2,
    ...(plan.minPeak ? { min_peak: plan.minPeak } : {}),
  };
}
