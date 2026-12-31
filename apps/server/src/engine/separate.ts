import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { autoParts, dryTrack, fissionQualityInfo, fissionSizeInfo, fissionSizes, isFission, removeInfo, restTrack, sepFiles, stemLabel, type RemoveKind, type SepModel, type SepPart, type SeparateChoice, type SizeQualities } from "@runo/shared";
import { config } from "../config";

export type SepStep = { model: SepModel; input: string; keep: Record<string, string>; mono?: boolean };
export type SepOutput = { track: string; label: string; from: string[] };
export type SeparationPlan = { steps: SepStep[]; outputs: SepOutput[]; dropSilent: boolean; models: SepModel[]; summary: string; vocalsFrom?: string };

export function missingSepModels(models: SepModel[]) {
  return models.filter((m) => !sepFiles(m).some((f) => existsSync(resolve(config.modelsDir, f))));
}

const multiStems: Partial<Record<SepPart, string>> = { drums: "drums", bass: "bass", guitar: "guitar", piano: "piano", other: "other" };

class Chain {
  steps: SepStep[] = [];
  outputs: SepOutput[] = [];
  models = new Set<SepModel>();
  private made = new Set<string>(["mix"]);

  constructor(
    private fission: SepModel | null,
    private dereverb: SepModel,
    private sung: boolean,
    private echoToo: boolean,
  ) {}

  run(model: SepModel, input: string, keep: Record<string, string>, mono = false) {
    const want = Object.fromEntries(Object.entries(keep).filter(([, buf]) => !this.made.has(buf)));
    if (Object.keys(want).length === 0) return;
    const same = this.steps.find((s) => s.model === model && s.input === input);
    if (same) Object.assign(same.keep, want);
    else this.steps.push({ model, input, keep: want, ...(mono ? { mono } : {}) });
    for (const buf of Object.values(want)) this.made.add(buf);
    this.models.add(model);
  }

  vocals() {
    if (this.sung) return "mix";
    if (this.fission) return this.multi("vocals");
    this.run("vocals", "mix", { Vocals: "v" });
    return "v";
  }

  instrumental() {
    if (this.fission) return ["mix", this.multi("vocals")];
    this.run("vocals", "mix", { Vocals: "v", Instrumental: "inst" });
    return ["inst"];
  }

  multi(stem: string) {
    this.run(this.fission ?? "multi", "mix", { [stem]: `m_${stem}` });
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
    this.run(this.dereverb, from, { noreverb: `${from}_dry` });
    return this.echoToo ? this.noEcho(`${from}_dry`) : `${from}_dry`;
  }

  noEcho(from: string) {
    this.run("deecho", from, { no_echo: `${from}_still` });
    return `${from}_still`;
  }

  remove(kind: RemoveKind): [string[], string[]] {
    if (kind === "reverb") return [[this.dry("mix")], [this.reverb("mix")]];
    if (kind === "both") {
      const kept = this.noEcho(this.dry("mix"));
      return [[kept], ["mix", kept]];
    }
    if (kind === "echo") this.run("deecho", "mix", { no_echo: "kept", echo: "gone" });
    else this.run("deeffect", "mix", { dry: "kept", effects: "gone" }, true);
    return [["kept"], ["gone"]];
  }

  reverb(from: string) {
    this.run(this.dereverb, from, { reverb: `${from}_rev` });
    return `${from}_rev`;
  }

  out(track: string, from: string[]) {
    this.outputs.push({ track, label: stemLabel(track), from });
  }
}

function partBuffer(c: Chain, part: SepPart, vocalSource: () => string): string[] {
  if (part === "vocals") return [vocalSource()];
  if (part === "lead_vocal") return [c.lead(vocalSource())];
  if (part === "backing_vocals") return [c.backing(vocalSource())];
  if (part === "instrumental") return c.instrumental();
  return [c.multi(multiStems[part] ?? "other")];
}

export function needsOnlyVocals(req: SeparateChoice) {
  if (req.mode === "split") return ["lead_vocal", "backing_vocals", "reverb", "dry_vocals"].includes(req.target);
  return req.mode === "advanced" && req.parts.every((p) => p === "lead_vocal" || p === "backing_vocals" || (p === "vocals" && req.dry));
}

export function planSeparation(req: SeparateChoice, has: (model: SepModel) => boolean = () => true, sung = false, careful = false, echoToo = false): SeparationPlan {
  const fission = req.separator === "fission" ? fissionSizeInfo[req.size].model : null;
  const c = new Chain(fission, (fission || careful) && has("fissionDereverb") ? "fissionDereverb" : "dereverb", sung && needsOnlyVocals(req), echoToo);
  if (req.mode === "dereverb") {
    const { label, kept, gone } = removeInfo[req.remove];
    const [stays, goes] = c.remove(req.remove);
    c.outputs.push({ track: "dry", label: kept, from: stays }, { track: "reverb", label: gone, from: goes });
    return { steps: c.steps, outputs: c.outputs, dropSilent: false, models: [...c.models], summary: label };
  }
  if (req.mode === "split") {
    const t = req.target;
    if (t === "vocals") {
      c.out(t, [c.vocals()]);
      c.out(restTrack(t), c.instrumental());
    } else {
      const buf = t === "reverb" ? [c.reverb(c.vocals())] : t === "dry_vocals" ? [c.dry(c.vocals())] : partBuffer(c, t, () => c.vocals());
      c.out(t, buf);
      c.out(restTrack(t), ["mix", ...buf]);
    }
    return { steps: c.steps, outputs: c.outputs, dropSilent: false, models: [...c.models], summary: stemLabel(t) };
  }

  const parts = req.mode === "auto" ? autoParts[req.separator] : [...new Set(req.parts)];
  const sings = (p: SepPart) => p === "vocals" || p === "lead_vocal" || p === "backing_vocals";
  const dryFirst = req.dry && parts.filter(sings).length > 1;
  const vocalSource = req.mode === "auto" ? () => c.multi("vocals") : () => (dryFirst ? c.dry(c.vocals()) : c.vocals());
  const firstVocal = parts.find(sings);
  for (const part of parts) {
    const from = partBuffer(c, part, vocalSource);
    if (dryFirst && sings(part)) {
      c.out(dryTrack(part), from);
      if (part === firstVocal) c.out("reverb", [c.reverb(c.vocals())]);
    } else if (req.dry && sings(part)) {
      const buf = from[0] as string;
      c.out(dryTrack(part), [c.dry(buf)]);
      if (part === firstVocal) c.out("reverb", [c.reverb(buf)]);
    } else c.out(part, from);
  }
  const summary = req.mode === "auto" ? "Auto split" : `${c.outputs.length} stems`;
  return { steps: c.steps, outputs: c.outputs, dropSilent: req.mode === "auto", models: [...c.models], summary };
}

const removers: SepModel[] = ["dereverb", "fissionDereverb", "deecho", "deeffect"];

export const onlyRemoves = (plan: SeparationPlan) => plan.models.every((m) => removers.includes(m));

export function planToSing(plan: SeparationPlan): SeparationPlan {
  const sung = plan.outputs[0] as SepOutput;
  const wet = plan.steps.find((s) => removers.includes(s.model))?.input ?? (sung.from[0] as string);
  return { ...plan, dropSilent: false, outputs: wet === sung.from[0] ? [sung] : [sung, { track: "wet", label: "Wet", from: [wet] }] };
}

export const needsModelList = (plan: SeparationPlan) => plan.models.some(isFission);

export type SplitCare = { fast?: boolean; quality?: SizeQualities };

export function finerPasses(model: SepModel, quality?: SizeQualities) {
  const size = fissionSizes.find((s) => fissionSizeInfo[s].model === model);
  const picked = size && quality?.[size];
  if (!picked || picked === "medium") return {};
  const { passes, overlap } = fissionQualityInfo[picked];
  return size === "large" ? { passes, overlap } : { overlap };
}

export function sepEngineRequest(plan: SeparationPlan, have: string[] = [], { fast = false, quality, stream = false }: SplitCare & { stream?: boolean } = {}) {
  return {
    steps: plan.steps.map((s) => {
      const files = sepFiles(s.model);
      return { ...s, model: files.find((f) => have.includes(f)) ?? files[0], ...finerPasses(s.model, quality) };
    }),
    outputs: plan.outputs.map((o) => ({ name: o.track, from: o.from })),
    overlap: !fast && plan.models.some(isFission) ? 2 : 1,
    stream,
  };
}
