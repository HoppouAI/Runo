import { voicePresetInfo, type VoiceTraining } from "./voice-training";

const minGain = 0.004;
const maxRise = 0.01;
const minSteps = 300;
const worseToStop = 4;
const worseToShow = 2;

export type VoiceOutlook = {
  gainStep: number;
  levelFrom: number | null;
  worseFrom: number | null;
  worseChecks: number;
  worseToStop: number;
  stopAt: number;
  secondsLeft: number | null;
  secondsMost: number | null;
};

function readPoints(points: VoiceTraining["points"]) {
  let ref = points[0]?.score ?? 0;
  let gainStep = points[0]?.step ?? 0;
  const verdicts = points.map((p, i) => {
    if (i === 0) return "improving" as const;
    if (ref - p.score > ref * minGain) {
      ref = p.score;
      gainStep = p.step;
      return "improving" as const;
    }
    return p.score - ref > ref * maxRise ? ("worse" as const) : ("flat" as const);
  });
  return { gainStep, verdicts };
}

export function voiceOutlook(t: VoiceTraining): VoiceOutlook {
  const read = readPoints(t.points);
  const last = t.points.at(-1)?.step ?? 0;
  const verdicts = t.points.map((p, i) => p.verdict || read.verdicts[i]);
  const gainStep = t.gainStep || (t.baseId ? 0 : read.gainStep);
  let worseChecks = 0;
  while (worseChecks < verdicts.length && verdicts[verdicts.length - 1 - worseChecks] === "worse") worseChecks++;
  const getsWorse = worseChecks >= worseToShow || (t.reason === "overtraining" && worseChecks > 0);
  const every = t.points.length > 1 ? last - (t.points.at(-2)?.step ?? 0) : 50;
  const patient = Math.max(minSteps, gainStep + (t.patience || voicePresetInfo[t.preset].patience));
  const soon = getsWorse ? Math.max(minSteps, last + (worseToStop - worseChecks) * every) : patient;
  const stopAt = t.autoStop ? Math.max(t.step, Math.min(t.steps, patient, soon)) : t.steps;
  const pace = t.secondsLeft === null || t.steps <= t.step ? null : t.secondsLeft / (t.steps - t.step);
  return {
    gainStep,
    levelFrom: gainStep > 0 && last > gainStep ? gainStep : null,
    worseFrom: getsWorse ? (t.points.at(-worseChecks)?.step ?? null) : null,
    worseChecks,
    worseToStop,
    stopAt,
    secondsLeft: pace === null ? null : pace * (stopAt - t.step),
    secondsMost: t.secondsLeft,
  };
}
