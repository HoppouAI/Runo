import { voiceOutlook, type VoiceOutlook, type VoiceTraining, type VoiceTrainStatus } from "@runo/shared";
import { isTraining } from "./use-voice-training";

export const count = (n: number) => Math.round(n).toLocaleString("en-US");

const labels: Record<VoiceTrainStatus, string> = { waiting: "Waiting", vocals: "Getting the vocals", preparing: "Preparing", training: "Training", saving: "Saving", done: "Ready", stopped: "Stopped", failed: "Did not finish" };

const noGain = (t: VoiceTraining) => t.status === "done" && !!t.baseId && !t.voiceId;

export const statusLabel = (t: VoiceTraining) => (t.stopping ? "Stopping" : noGain(t) ? "Not better" : labels[t.status]);

export const statusTone = (t: VoiceTraining) => (t.status === "failed" ? "text-accent-error" : t.status === "done" && !noGain(t) ? "text-accent-success" : isTraining(t) ? "text-accent-brand" : "text-foreground-secondary");

export function span(seconds: number) {
  if (seconds < 50) return "under a minute";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 90) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  return `${Math.round(minutes / 6) / 10} hours`;
}

export function finishText(o: VoiceOutlook) {
  if (o.secondsLeft === null) return "Working it out";
  const least = span(o.secondsLeft);
  return least === "under a minute" ? "Under a minute" : `About ${least}`;
}

export function story(t: VoiceTraining): string {
  const o = voiceOutlook(t);
  if (t.stopping) return "It keeps the best version so far.";
  if (t.status === "training") {
    if (o.worseFrom !== null) return `Getting worse since step ${count(o.worseFrom)}, so it is starting to overtrain. It stops after ${o.worseToStop} worse checks in a row, ${o.worseChecks} so far.`;
    if (!t.autoStop) return `Runs all ${count(t.steps)} steps, stopping by itself is off.`;
    if (t.points.length < 2) return "The first checks come in soon. They tell how close the voice is.";
    const since = t.points.filter((p) => p.step > o.gainStep).length;
    if (t.baseId && o.gainStep === 0) return `Not better than ${t.baseName} yet. It stops at step ${count(o.stopAt)} unless that changes, and your voice stays as it is.`;
    if (since >= 2) return `No real improvement since step ${count(o.gainStep)}. It stops at step ${count(o.stopAt)} unless the voice gets better again.`;
    return `Still getting better. It goes on until step ${count(t.steps)}, or stops earlier once it levels off.`;
  }
  if (t.message) return t.message;
  if (t.status === "waiting") return "Starts in a moment.";
  if (t.status === "saving") return "Packing the best version into a voice.";
  if (t.status === "stopped") return `You stopped it at step ${count(t.step)} of ${count(t.steps)}. The voice is from step ${count(t.keptStep)}.`;
  if (t.status !== "done") return "";
  if (t.baseId && !t.voiceId) return `${count(t.step)} more steps did not make it better than ${t.baseName}, so there is no new voice. Your old one is still in My Voices. New recordings of the same person can help more than more steps.`;
  if (t.baseId && t.startScore === null) return `There was too little audio to keep some back, so this one was never compared with ${t.baseName}. Listen to both before you pick one.`;
  if (!t.early) return `Went all the way to step ${count(t.step)}. The voice is from step ${count(t.keptStep)}.`;
  if (t.reason === "overtraining" || o.worseFrom !== null) return `Stopped by itself at step ${count(t.step)} because it started to overtrain. The voice is from step ${count(t.keptStep)}, before that.`;
  return `Stopped by itself at step ${count(t.step)}. It leveled off at step ${count(o.gainStep)}, and ${count(t.step - o.gainStep)} more steps did not make it better.`;
}
