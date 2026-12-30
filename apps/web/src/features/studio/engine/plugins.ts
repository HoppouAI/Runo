import { pluginPrefix, type StudioEffect, type StudioPlugin, type StudioPluginRun, type StudioTrack } from "@runo/shared";
import { gainNode, type FxDef, type FxParam } from "./fx-core";

export type PluginRunner = (run: StudioPluginRun, audio: Float32Array | null, signal?: AbortSignal) => Promise<Float32Array>;

const defs = new Map<string, FxDef>();
let runner: PluginRunner | null = null;

export const setPluginRunner = (next: PluginRunner) => {
  runner = next;
};

export const riserType = "riser";
export const pluginCategory = "VST Plugins";
export const isPluginType = (type: string) => type.startsWith(pluginPrefix);
export const pluginType = (id: string) => `${pluginPrefix}${id}`;
export const pluginId = (type: string) => type.slice(pluginPrefix.length);
export const pluginDef = (type: string) => defs.get(type);

const ended = /^([-+]?\s*\d*\.?\d+)\s*(.*)$/;

function readText(text: string | undefined) {
  const found = ended.exec(text ?? "");
  return found ? { value: Number(found[1]?.replace(/\s/g, "")), after: found[2] ?? "" } : null;
}

const spotOf = (texts: string[], value: number) => {
  const at = Math.max(0, Math.min(1, value)) * (texts.length - 1);
  const i = Math.min(texts.length - 2, Math.floor(at));
  return { i, part: at - i };
};

export function pluginText({ texts = [], suffix = "" }: FxParam, value: number) {
  if (texts.length < 2) return value.toFixed(2);
  const { i, part } = spotOf(texts, value);
  const [a, b] = [readText(texts[i]), readText(texts[i + 1])];
  if (!a || !b || a.after !== b.after) return texts[part < 0.5 ? i : i + 1] ?? "";
  const number = a.value + (b.value - a.value) * part;
  const size = Math.abs(number);
  const shown = Number(number.toFixed(size >= 100 ? 0 : size >= 10 ? 1 : 2));
  return `${shown} ${a.after || suffix}`.trim();
}

export function pluginValue({ texts = [] }: FxParam, shown: number) {
  for (let i = 0; i < texts.length - 1; i++) {
    const [a, b] = [readText(texts[i]), readText(texts[i + 1])];
    if (!a || !b || a.value === b.value) continue;
    const part = (shown - a.value) / (b.value - a.value);
    if (part >= 0 && part <= 1) return (i + part) / (texts.length - 1);
  }
  const [first, last] = [readText(texts[0]), readText(texts[texts.length - 1])];
  if (!first || !last) return null;
  return Math.abs(shown - first.value) < Math.abs(shown - last.value) ? 0 : 1;
}

export function addPlugin({ id, name, maker, instrument, params }: StudioPlugin) {
  defs.set(pluginType(id), {
    type: pluginType(id),
    name,
    blurb: maker ? `VST by ${maker}.` : "VST plugin.",
    category: pluginCategory,
    instrument,
    params: params.map(({ key, label, unit, value, menu, texts }) => (menu ? { key, label, min: 0, max: texts.length - 1, value: Math.round(value * (texts.length - 1)), options: texts } : { key, label, min: 0, max: 1, value, texts, suffix: unit })),
    build: ({ ctx }) => {
      const through = gainNode(ctx);
      return { input: through, output: through, update: () => undefined };
    },
  });
}

export const rawOf = ({ options, max }: FxParam, value: number) => Math.max(0, Math.min(1, options ? value / Math.max(1, max) : value));
export const shownOf = ({ options, max }: FxParam, raw: number) => (options ? Math.round(raw * max) : raw);

const running = (track: StudioTrack) => (track.effectsOn ? track.effects.filter((e) => e.on && (defs.has(e.type) || e.type === riserType)) : []);
const isVoice = (effect: StudioEffect) => !!defs.get(effect.type)?.instrument;

export const isVoiceEffect = isVoice;
export const pluginVoice = (track: StudioTrack) => (track.type === "instrument" ? track.effects.find((e) => e.on && isVoice(e)) : undefined);
export const withVoice = (track: StudioTrack, voice: StudioEffect | null): StudioTrack => ({ ...track, effects: [...(voice ? [voice] : []), ...track.effects.filter((e) => !isVoice(e))] });
export const pluginEffect = (effect: StudioEffect) => effect.type === riserType || (defs.has(effect.type) && !isVoice(effect));
export const hasPlugin = (track: StudioTrack) => !!pluginVoice(track) || running(track).some(pluginEffect);

export function pluginSettings(effect: StudioEffect) {
  const params = defs.get(effect.type)?.params ?? [];
  const values = Object.fromEntries(params.flatMap((p) => (effect.params[p.key] === undefined ? [] : [[p.key, rawOf(p, effect.params[p.key] as number)]])));
  return { id: pluginId(effect.type), values, state: effect.state ?? "" };
}

export async function runPlugin(run: StudioPluginRun, audio: AudioBuffer | null, signal?: AbortSignal) {
  if (!runner) throw new Error("Plugins can't run here");
  let both: Float32Array | null = null;
  if (audio) {
    both = new Float32Array(run.frames * 2);
    both.set(audio.getChannelData(0).subarray(0, run.frames), 0);
    both.set(audio.getChannelData(audio.numberOfChannels > 1 ? 1 : 0).subarray(0, run.frames), run.frames);
  }
  const done = await runner(run, both, signal);
  if (done.length !== run.frames * 2) throw new Error("The plugin gave back the wrong amount of audio");
  const out = new AudioBuffer({ numberOfChannels: 2, length: run.frames, sampleRate: 48000 });
  out.copyToChannel(done.subarray(0, run.frames) as Float32Array<ArrayBuffer>, 0);
  out.copyToChannel(done.subarray(run.frames) as Float32Array<ArrayBuffer>, 1);
  return out;
}

export function mixInto(dry: AudioBuffer, wet: AudioBuffer, share: (sample: number) => number) {
  const step = 128;
  for (let c = 0; c < wet.numberOfChannels; c++) {
    const out = wet.getChannelData(c);
    const plain = dry.getChannelData(Math.min(c, dry.numberOfChannels - 1));
    let from = share(0);
    for (let at = 0; at < out.length; at += step) {
      const to = share(at + step);
      const end = Math.min(out.length, at + step);
      for (let i = at; i < end; i++) {
        const mix = from + ((to - from) * (i - at)) / step;
        out[i] = (out[i] as number) * mix + (plain[i] ?? 0) * (1 - mix);
      }
      from = to;
    }
  }
  return wet;
}
