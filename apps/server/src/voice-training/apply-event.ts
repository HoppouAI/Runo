import { VoiceTrainPoint, type VoiceTraining } from "@runo/shared";
import type { TrainEvent } from "./run";

type Context = { yielding: boolean; further: boolean; server: string };
type Change = { patch: Partial<VoiceTraining>; save: boolean } | null;

const quiet = ["settings_changed", "bad_checkpoint", "gpu_busy"];
const live = (patch: Partial<VoiceTraining>): Change => ({ patch, save: false });
const kept = (patch: Partial<VoiceTraining>): Change => ({ patch, save: true });

export function applyEvent(t: VoiceTraining, e: TrainEvent, { yielding, further, server }: Context): Change {
  if (e.event === "waiting") return kept({ status: "waiting", message: e.message, secondsLeft: null });
  if (e.event === "start") return kept({ card: e.card.name, steps: e.steps });
  if (e.event === "dataset") return kept({ audioSeconds: Math.round(e.seconds), rate: e.rate ?? t.rate });
  if (e.event === "warning") return e.message && !quiet.includes(e.code) && !t.warnings.includes(e.message) ? kept({ warnings: [...t.warnings, e.message].slice(-6) }) : null;
  if (e.event === "eval") {
    if (e.raw_score === null) return null;
    if (e.step === 0) return further ? kept({ startScore: e.raw_score }) : null;
    const verdict = VoiceTrainPoint.shape.verdict.parse(e.verdict);
    const point = { step: e.step, raw: e.raw_score, score: e.score ?? e.raw_score, verdict };
    const gainStep = e.steps_without_gain === undefined ? t.gainStep : e.step - e.steps_without_gain;
    return kept({ points: [...t.points.filter((p) => p.step < e.step), point].slice(-400), keptStep: e.kept_step ?? t.keptStep, gainStep, patience: e.patience ?? t.patience });
  }
  if (e.event !== "progress") return null;
  const message = yielding ? t.message : "";
  if (e.stage === "train") return live({ status: "training", message, step: e.step, steps: e.total, percent: e.percent, secondsLeft: e.seconds_left ?? null, epoch: e.epoch ?? t.epoch, stepMs: Math.round(e.ms_per_step ?? t.stepMs), memoryMb: Math.round(e.memory?.used_mb ?? t.memoryMb), cardMb: Math.round(e.memory?.card_total_mb ?? t.cardMb) });
  if (e.stage === "finish") return live({ status: "saving", message: message || "Saving the voice", percent: 100, secondsLeft: null });
  if (e.stage === "setup") return live({ status: "preparing", message: "Getting the model ready", percent: 100, secondsLeft: null });
  if (e.stage === "send") return live({ status: "preparing", message: `Sending the recordings to ${server}`, percent: e.percent, secondsLeft: null });
  return live({ status: "preparing", message: e.stage === "download" ? "Downloading the base voice" : "Listening to your recordings", percent: e.percent, secondsLeft: null });
}
