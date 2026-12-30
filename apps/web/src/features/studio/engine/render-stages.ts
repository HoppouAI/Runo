import type { StudioDoc, StudioEffect, StudioTrack } from "@runo/shared";
import { automationAt } from "../model";
import { knobKey, ridesKnobs } from "./automation";
import { StandIn, StandInContext, stepRunner, type Step } from "./direct";
import { effectDef, effectValues } from "./effects";
import { gainNode, measureLags } from "./fx-core";
import { activeEffects, effectLag, isBlended, isTuned, keyOf, loadWorklets, trackDelay, TrackStrip } from "./graph";
import { buildFx, MasterFront, masterLag, masterSettings, MasterStrip } from "./master";
import { applyPlugin, playPlugin } from "./plugin-stages";
import { hasPlugin, isPluginType, mixInto, pluginEffect, pluginVoice } from "./plugins";
import { scheduleTrack } from "./schedule";
import { isTuneLane, tuneCurve, tuneOptions } from "./tune-knobs";

export type Shot = { doc: StudioDoc; whole?: StudioDoc; from: number; to: number; spb: number; seconds: number; signal?: AbortSignal };
export type Progress = (ratio: number) => void;
type Stage = { effects: StudioEffect[]; lag: number } | { steps: Step[]; lag: number } | { plugin: StudioEffect; lag: number };

export const sampleRate = 48000;
const lead = 0.7;
const slice = 1;

export const headSeconds = () => lead + masterLag();
export const beatOf = ({ from, spb }: Shot, sample: number) => from + (sample / sampleRate - lead) / spb;
const openContext = ({ seconds }: Shot) => new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);

function play(ctx: BaseAudioContext, audio: AudioBuffer, target: AudioNode) {
  const source = ctx.createBufferSource();
  source.buffer = audio;
  source.connect(target);
  source.start();
}

const automated = (track: StudioTrack, effect: StudioEffect) => Object.entries(track.automation).some(([key, points]) => key.startsWith(knobKey(effect.id, "")) && points.length > 0);

function stepsOf(effect: StudioEffect, doc: StudioDoc) {
  try {
    const node = effectDef(effect.type)?.build({ ctx: new StandInContext() as unknown as BaseAudioContext, bpm: () => doc.bpm, key: () => keyOf(doc) });
    const first: unknown = node?.input;
    if (!node || !(first instanceof StandIn) || node.sync || node.stop || node.follows?.length) return null;
    node.update(effectValues(effect), null);
    return first.steps();
  } catch {
    return null;
  }
}

const curveOf = (track: StudioTrack, { doc, whole = doc, from, spb, seconds }: Shot, delay: number) => tuneCurve(track, whole, (time) => from + (time + delay - lead) / spb, seconds);

function stagesOf(track: StudioTrack, shot: Shot, delay: number) {
  const { doc } = shot;
  const stages: Stage[] = [{ effects: [], lag: 0 }];
  const add = (steps: Step[] | null, effect: StudioEffect | null) => {
    const last = stages[stages.length - 1] as Stage;
    if (steps) {
      if ("steps" in last) last.steps.push(...steps);
      else stages.push({ steps, lag: 0 });
    } else if (effect) {
      if ("effects" in last) last.effects.push(effect);
      else stages.push({ effects: [effect], lag: 0 });
    }
    if (effect) (stages[stages.length - 1] as Stage).lag += effectLag(effect);
  };
  if (isTuned(track)) add([{ name: "runo-tune", options: { ...tuneOptions(track, doc, false), curve: curveOf(track, shot, delay) }, values: {} }], null);
  for (const effect of activeEffects(track)) {
    if (pluginEffect(effect)) stages.push({ plugin: effect, lag: 0 });
    else if (!isPluginType(effect.type)) add(automated(track, effect) ? null : stepsOf(effect, doc), effect);
  }
  if (!("effects" in (stages[stages.length - 1] as Stage))) stages.push({ effects: [], lag: 0 });
  return stages;
}

export async function renderTrack(track: StudioTrack, shot: Shot, onProgress: Progress, wet = false) {
  const run = stepRunner();
  const delay = trackDelay(track, false, sampleRate);
  if (hasPlugin(track) && isBlended(track)) return blendPlugins(track, shot, onProgress, wet);
  if (!run || (isBlended(track) && !hasPlugin(track))) return renderStage(track, shot, { delay, after: 0, audio: null, last: !wet, onProgress });
  const stages = stagesOf(track, shot, delay);
  const clock = { frames: openContext(shot).length, sampleRate, signal: shot.signal };
  const voice = pluginVoice(track);
  let audio: AudioBuffer | null = voice ? await playPlugin(track, voice, { ...clock, beatAt: (s) => beatOf(shot, s + delay * sampleRate), from: shot.from, to: shot.to, beatsPerBar: shot.doc.beatsPerBar, timeOf: (beat) => lead + (beat - shot.from) * shot.spb - delay }) : null;
  for (const [i, stage] of stages.entries()) {
    const last = !wet && i === stages.length - 1;
    if ("steps" in stage && audio) audio = await run(stage.steps, audio);
    const after = stages.slice(i + 1).reduce((sum, s) => sum + s.lag, 0);
    if ("plugin" in stage && audio) audio = await applyPlugin(track, stage.plugin, audio, { ...clock, beatAt: (s) => beatOf(shot, s + after * sampleRate) });
    if ("plugin" in stage || "steps" in stage || (wet && audio && stage.effects.length === 0)) continue;
    const knobs = Object.fromEntries(Object.entries(track.automation).filter(([key]) => key.startsWith("fx:")));
    const part: StudioTrack = { ...track, effects: stage.effects, tune: { ...track.tune, on: false }, ...(last ? {} : { volume: 0, pan: 0, automation: knobs }) };
    audio = await renderStage(part, shot, { delay, after, audio, last, onProgress: (ratio) => onProgress((i + ratio) / stages.length) });
  }
  return audio as AudioBuffer;
}

async function blendPlugins(track: StudioTrack, shot: Shot, onProgress: Progress, wet: boolean) {
  const { blend: points, ...automation } = track.automation;
  const whole = { ...track, blend: 1, automation };
  const voice = pluginVoice(track);
  const done = await renderTrack(whole, shot, onProgress, true);
  const plain = await renderTrack({ ...whole, effects: voice ? [voice] : [] }, shot, () => undefined, true);
  const mixed = mixInto(plain, done, (sample) => Math.max(0, Math.min(1, automationAt(points ?? [], beatOf(shot, sample), track.blend))));
  if (wet) return mixed;
  return renderStage({ ...whole, effects: [], tune: { ...track.tune, on: false } }, shot, { delay: 0, after: 0, audio: mixed, last: true, onProgress });
}

export const wetStart = lead;

export function renderWet(track: StudioTrack, shot: Shot) {
  const automation = Object.fromEntries(Object.entries(track.automation).filter(([key]) => key.startsWith("fx:") || isTuneLane(key) || key === "blend"));
  return renderTrack({ ...track, volume: 0, pan: 0, automation }, shot, () => undefined, true);
}

const plain = new Map<string, boolean>();

function needsWorklets(type: string) {
  const known = plain.get(type);
  if (known !== undefined) return known;
  let needs = false;
  try {
    buildFx(type, new OfflineAudioContext(2, 128, sampleRate));
  } catch {
    needs = true;
  }
  plain.set(type, needs);
  return needs;
}

type StageOptions = { delay: number; after: number; audio: AudioBuffer | null; last: boolean; onProgress: Progress };

async function renderStage(track: StudioTrack, shot: Shot, { delay, after, audio, last, onProgress }: StageOptions) {
  const { doc, from, to, spb, seconds } = shot;
  const ctx = openContext(shot);
  if (activeEffects(track).some((e) => last || needsWorklets(e.type)) || isTuned(track)) await loadWorklets(ctx);
  else if (!last) await measureLags();
  const timeOf = (beat: number) => lead + (beat - from) * spb;
  const strip = new TrackStrip(ctx, () => doc.bpm, ctx.destination, gainNode(ctx, 0));
  if (!last) strip.skipPanner(ctx.destination);
  strip.after = after;
  strip.whole = shot.whole ?? doc;
  strip.curve = isTuned(track) ? curveOf(track, shot, delay) : undefined;
  strip.ride(track, from, null);
  strip.update(track, doc, false);
  strip.sync(lead, from);
  strip.automate(track, from, to, timeOf, true);

  const steps = new Map<number, (() => void)[]>();
  const later = (time: number, work: () => void) => {
    const frame = Math.floor((time * sampleRate) / 128) * 128;
    if (frame <= 0) work();
    else if (frame < ctx.length) steps.set(frame, [...(steps.get(frame) ?? []), work]);
  };
  if (audio) play(ctx, audio, strip.input);
  const sliceBeats = slice / spb;
  for (let beat = from; beat < to; beat += sliceBeats) {
    const until = Math.min(to, beat + sliceBeats);
    if (audio) later(timeOf(beat), () => onProgress(Math.min(1, ctx.currentTime / seconds)));
    else {
      later(timeOf(beat) - delay - 0.02, () => {
        onProgress(Math.min(1, ctx.currentTime / seconds));
        scheduleTrack(ctx, strip.input, track, doc, { from: beat, to: until, until: to, fresh: beat === from, timeOf: (b) => timeOf(b) - delay });
      });
    }
  }
  if (ridesKnobs(track)) {
    let look = "";
    for (let time = lead; time < seconds; time += 0.03) {
      const beat = from + (time - lead) / spb;
      const next = strip.knobs(track, beat).map((k) => k.key).join("|");
      if (next === look) continue;
      look = next;
      later(time, () => strip.ride(track, beat, ctx.currentTime));
    }
  }
  for (const [frame, work] of steps) {
    void ctx.suspend(frame / sampleRate).then(() => {
      for (const job of work) job();
      return ctx.resume();
    });
  }
  const rendered = await ctx.startRendering();
  strip.dispose();
  return rendered;
}

export async function renderMaster(dry: AudioBuffer | null, send: AudioBuffer | null, shot: Shot) {
  const run = stepRunner();
  const ctx = openContext(shot);
  if (!run) {
    await loadWorklets(ctx);
    const master = new MasterStrip(ctx, ctx.destination);
    master.update(shot.doc.master, false);
    if (dry) play(ctx, dry, master.input);
    if (send) play(ctx, send, master.reverb);
    return ctx.startRendering();
  }
  const settings = masterSettings(shot.doc.master);
  const front = new MasterFront(ctx, !!send);
  front.update(settings, shot.doc.master.eqOn, null);
  if (dry) play(ctx, dry, front.input);
  if (send) play(ctx, send, front.reverb);
  if (!settings.mastered) front.plain.connect(gainNode(ctx, settings.gain)).connect(ctx.destination);
  else front.mastered.connect(ctx.destination);
  let audio = await ctx.startRendering();
  if (settings.mastered) {
    audio = await run([{ name: "runo-dynamics", values: settings.glue }], audio);
    const back = openContext(shot);
    const width = buildFx("width", back);
    width.update({ width: settings.width }, null);
    play(back, audio, width.input);
    width.output.connect(gainNode(back, settings.gain)).connect(back.destination);
    audio = await back.startRendering();
  }
  return run([{ name: "runo-limiter", values: settings.limit }], audio);
}
