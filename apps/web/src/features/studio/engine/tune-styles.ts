import type { StudioDoc, StudioTrack, StudioTune } from "@runo/shared";
import { scaleNotes } from "../model";

export type TuneVoice = {
  gain: number;
  semitones?: number;
  steps?: number;
  fixed?: number;
  detune?: number;
  pan?: number;
  delay?: number;
  formant?: number;
  natural?: boolean;
  wobble?: [hz: number, semitones: number];
};
export type TuneTone = { low?: number; high?: number; drive?: number; hold?: number };
export type TuneGroup = "Essentials" | "Hip Hop" | "Hyperpop" | "Sci-Fi";
export type TuneStyle = { id: string; name: string; blurb: string; group: TuneGroup; voices: TuneVoice[]; tone?: TuneTone; ease?: number };

export const tuneGroups: TuneGroup[] = ["Essentials", "Hip Hop", "Hyperpop", "Sci-Fi"];

export const tuneStyles: TuneStyle[] = [
  { id: "classic", name: "Classic", blurb: "One voice, pulled into tune.", group: "Essentials", voices: [{ gain: 1 }] },
  { id: "double", name: "Double", blurb: "Two more takes behind you, left and right.", group: "Essentials", voices: [{ gain: 0.85 }, { gain: 0.42, detune: 11, pan: -0.8, delay: 17 }, { gain: 0.42, detune: -11, pan: 0.8, delay: 26 }] },
  { id: "stack", name: "Big Stack", blurb: "Thirds, fifths and a low octave.", group: "Essentials", voices: [{ gain: 0.75 }, { gain: 0.38, steps: 2, pan: -0.6, delay: 14 }, { gain: 0.32, steps: 4, pan: 0.6, delay: 22 }, { gain: 0.28, semitones: -12, delay: 9 }] },
  { id: "soft", name: "Soft", blurb: "Gentle fixes that keep your slides and vibrato.", group: "Essentials", voices: [{ gain: 1, natural: true }], ease: 0.55 },
  { id: "third", name: "Third", blurb: "A harmony above that follows the key.", group: "Essentials", voices: [{ gain: 0.85 }, { gain: 0.46, steps: 2, pan: 0.3, delay: 15 }] },
  { id: "octaves", name: "Octaves", blurb: "Above and below at once.", group: "Essentials", voices: [{ gain: 0.78 }, { gain: 0.42, semitones: -12 }, { gain: 0.24, semitones: 12 }] },

  { id: "street", name: "Street", blurb: "Tight lead with a low shadow.", group: "Hip Hop", voices: [{ gain: 0.88 }, { gain: 0.3, semitones: -12, delay: 10 }, { gain: 0.22, detune: 9, pan: -0.7, delay: 19 }, { gain: 0.22, detune: -9, pan: 0.7, delay: 27 }] },
  { id: "rasp", name: "Rasp", blurb: "Warm grit on a tuned lead.", group: "Hip Hop", voices: [{ gain: 1 }], tone: { drive: 2.6, low: 70 } },
  { id: "deep", name: "Deep", blurb: "A bigger, darker you.", group: "Hip Hop", voices: [{ gain: 1, semitones: -5, formant: -4 }] },
  { id: "duet", name: "Low Duet", blurb: "A harmony below that follows the key.", group: "Hip Hop", voices: [{ gain: 0.85 }, { gain: 0.46, steps: -2, pan: -0.3, delay: 15 }] },
  { id: "haze", name: "Haze", blurb: "Soft top, blurry harmonies.", group: "Hip Hop", voices: [{ gain: 0.8 }, { gain: 0.34, steps: 2, pan: -0.8, delay: 38, detune: 8 }, { gain: 0.34, steps: -3, pan: 0.8, delay: 52, detune: -8 }], tone: { high: 6500 } },
  { id: "phone", name: "Phone Line", blurb: "Thin and crunchy, like a call.", group: "Hip Hop", voices: [{ gain: 1.15 }], tone: { low: 420, high: 3300, drive: 3 } },

  { id: "sugar", name: "Sugar", blurb: "Bright, small and sweet.", group: "Hyperpop", voices: [{ gain: 0.85, formant: 2.5 }, { gain: 0.24, semitones: 12, formant: 3, delay: 8 }] },
  { id: "tiny", name: "Tiny", blurb: "An octave up, chipmunk size.", group: "Hyperpop", voices: [{ gain: 0.95, semitones: 12, formant: 5 }] },
  { id: "glass", name: "Glass", blurb: "Shiny octave and fifth on top.", group: "Hyperpop", voices: [{ gain: 0.7 }, { gain: 0.36, semitones: 12, detune: 12, pan: -0.6 }, { gain: 0.26, semitones: 19, detune: -12, pan: 0.6 }], tone: { low: 160 } },
  { id: "pixel", name: "Pixel", blurb: "Crushed down to game sound.", group: "Hyperpop", voices: [{ gain: 1 }], tone: { hold: 7 } },
  { id: "overload", name: "Overload", blurb: "Doubled and pushed too far.", group: "Hyperpop", voices: [{ gain: 0.9 }, { gain: 0.5, detune: 22, pan: -0.8, delay: 11 }, { gain: 0.5, detune: -22, pan: 0.8, delay: 18 }], tone: { drive: 6, low: 120 } },
  { id: "helium", name: "Helium", blurb: "Same notes, half the throat.", group: "Hyperpop", voices: [{ gain: 0.95, formant: 5.5 }] },

  { id: "android", name: "Android", blurb: "Stuck on one note, doubled.", group: "Sci-Fi", voices: [{ gain: 0.75, fixed: 0, natural: true }, { gain: 0.42, fixed: 0, natural: true, semitones: -12 }, { gain: 0.3, fixed: 0, natural: true, detune: 24, pan: 0.5 }] },
  { id: "engine", name: "Choir Engine", blurb: "Your words on a held chord.", group: "Sci-Fi", voices: [{ gain: 0.6, fixed: 0, natural: true }, { gain: 0.45, fixed: 2, natural: true, pan: -0.6, delay: 6 }, { gain: 0.45, fixed: 4, natural: true, pan: 0.6, delay: 11 }, { gain: 0.34, fixed: 0, natural: true, semitones: -12 }] },
  { id: "hive", name: "Hive", blurb: "A crowd of slightly wrong copies.", group: "Sci-Fi", voices: [{ gain: 0.5 }, { gain: 0.4, detune: 34, pan: -0.9, delay: 12 }, { gain: 0.4, detune: -34, pan: 0.9, delay: 21 }, { gain: 0.32, semitones: -12, detune: 18, pan: -0.4, delay: 30 }, { gain: 0.24, semitones: 12, detune: -18, pan: 0.4, delay: 7 }] },
  { id: "visitor", name: "Visitor", blurb: "Big throat, shaky pitch.", group: "Sci-Fi", voices: [{ gain: 0.95, formant: -4.5, wobble: [6.5, 0.7] }] },
  { id: "ghost", name: "Ghost", blurb: "Thin, late echoes of you.", group: "Sci-Fi", voices: [{ gain: 0.6, formant: 1.5 }, { gain: 0.36, steps: 2, formant: 3, pan: -0.9, delay: 60 }, { gain: 0.36, steps: 4, formant: 3, pan: 0.9, delay: 82 }], tone: { low: 320 } },
  { id: "drone", name: "Monolith", blurb: "Very low, very still.", group: "Sci-Fi", voices: [{ gain: 0.95, fixed: 0, semitones: -12, formant: -3 }, { gain: 0.3, fixed: 4, semitones: -12, formant: -3, pan: 0.4 }] },
];

export const tuneStyle = (id: string) => tuneStyles.find((s) => s.id === id) ?? (tuneStyles[0] as TuneStyle);

export const tuneLatency = (tune: StudioTune, live: boolean, sampleRate: number) => (live || tune.algorithm === "live" ? 0 : (Math.ceil((0.072 * sampleRate) / 16) * 16) / sampleRate);

export function tuneNotes(tune: StudioTune, doc: Pick<StudioDoc, "key" | "scale">) {
  if (tune.custom) return { root: tune.key, notes: tune.custom };
  const root = tune.useProjectKey ? (doc.key ?? 0) : tune.key;
  const allowed = scaleNotes(root, tune.useProjectKey ? (doc.key === null ? "chromatic" : doc.scale) : tune.scale);
  return { root, notes: Array.from({ length: 12 }, (_, n) => allowed.has(n)) };
}

export function tuneOptions(track: StudioTrack, doc: StudioDoc, live: boolean) {
  const { tune } = track;
  const style = tuneStyle(tune.style);
  return { ...tuneNotes(tune, doc), amount: tune.amount * (style.ease ?? 1), voices: style.voices, tone: style.tone, harmony: tune.harmony, algorithm: live ? "live" : tune.algorithm };
}
