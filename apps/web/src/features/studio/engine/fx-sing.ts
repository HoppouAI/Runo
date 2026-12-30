import { studioNoteNames } from "@runo/shared";
import { noSource, noteStops, notesAt } from "./follow-notes";
import { choice, hz, pct, worklet, workletParam, type FxDef, type FxEnv, type FxNode, type FxValues } from "./fx-core";
import { transpose } from "./fx-chop";

export const tuneLag = 3888 / 48000;
const synthLag = 0.06;
const v = (p: FxValues, key: string) => p[key] ?? 0;
const share = (p: FxValues, key: string) => v(p, key) / 100;
export const shares = (p: FxValues, keys: string[]) => Object.fromEntries(keys.map((key) => [key, share(p, key)]));
export const ms = (key: string, label: string, min: number, max: number, value: number) => ({ key, label, min, max, value, unit: "ms" as const, log: min > 0 });
const intervals = ["Off", "Octave Down", "Sixth Down", "Fifth Down", "Fourth Down", "Third Down", "Same Note", "Third Up", "Fourth Up", "Fifth Up", "Sixth Up", "Octave Up", "Tenth Up"];
const voices: [interval: number, level: number][] = [[7, 70], [9, 55], [0, 60], [0, 60]];
export const inKey = choice("notes", "Notes", ["In the song key", "Every semitone"], 0);
export const maskOf = (env: FxEnv, p: FxValues) => (v(p, "notes") === 0 ? env.key().mask : 4095);

function single({ ctx }: FxEnv, name: string, read: (p: FxValues) => Record<string, number>, follows: string[] = []): FxNode {
  const node = worklet(ctx, name);
  return {
    input: node,
    output: node,
    follows: follows.map((key) => node.parameters.get(key) as AudioParam),
    update: (p, now) => {
      for (const [key, value] of Object.entries(read(p))) workletParam(node, key, value, now);
    },
  };
}

export const singFx: FxDef[] = [
  {
    type: "harmonizer",
    name: "Harmonizer",
    blurb: "Sings along in up to four voices that stay in the key of the song.",
    words: "harmony harmonies choir backing vocals thirds fifths stack layers",
    category: "Voice",
    wide: true,
    params: [
      ...voices.map(([interval], i) => choice(`v${i + 1}`, `Voice ${i + 1}`, intervals, interval)),
      inKey,
      ...voices.map(([, level], i) => pct(`g${i + 1}`, `Level ${i + 1}`, level)),
      transpose("formant", "Formant", 12),
      pct("tight", "Tightness", 50),
      pct("human", "Humanize", 25),
      { key: "late", label: "Timing", min: 0, max: 60, value: 15, unit: "ms" },
      pct("spread", "Spread", 70),
      pct("dry", "Original", 100),
    ],
    lag: () => tuneLag,
    build: (env) =>
      single(env, "runo-harmony", (p) => ({
        ...Object.fromEntries(voices.map((_, i) => [`v${i + 1}`, v(p, `v${i + 1}`)])),
        ...shares(p, [...voices.map((_, i) => `g${i + 1}`), "tight", "human", "spread", "dry"]),
        formant: v(p, "formant"),
        late: v(p, "late") / 1000,
        scale: maskOf(env, p),
      })),
  },
  {
    type: "vocoder",
    name: "Vocoder",
    blurb: "Makes a synth talk with the voice. It can play the notes of another track.",
    words: "robot talkbox talk box synth robotic daft speech",
    category: "Voice",
    wide: true,
    source: { label: "Play Notes From", none: "No track", notes: true, picked: { notes: 2 }, cleared: { notes: 0 } },
    params: [
      choice("notes", "Notes", ["Follow the voice", "Hold one note", "From a track"], 0),
      choice("chord", "Chord", ["Single note", "Power", "Major", "Minor", "Suspended", "Major seventh", "Minor seventh", "Octaves"], 1),
      choice("root", "Held Note", ["Song key", ...studioNoteNames], 0),
      choice("wave", "Synth", ["Saw", "Square", "Thin pulse", "Triangle", "Sine", "Noise, a whisper"], 0),
      choice("octave", "Octave", ["3 down", "2 down", "1 down", "As sung", "1 up", "2 up", "3 up"], 3),
      { key: "bands", label: "Bands", min: 4, max: 40, value: 24, step: 1 },
      { key: "focus", label: "Focus", min: 30, max: 300, value: 100, unit: "%" },
      hz("low", "Lowest", 40, 1000, 90),
      hz("high", "Highest", 2000, 16000, 11000),
      transpose("shift", "Formant", 12),
      ms("attack", "Attack", 0.5, 200, 4),
      ms("release", "Release", 2, 1000, 40),
      { key: "glide", label: "Glide", min: 0, max: 500, value: 20, unit: "ms" },
      pct("detune", "Detune", 15),
      pct("breath", "Breath", 10),
      pct("sharp", "S Sounds", 40),
      pct("spread", "Spread", 40),
      { key: "level", label: "Level", min: 0, max: 400, value: 100, unit: "%" },
      pct("dry", "Original", 0),
      pct("mix", "Vocoder", 100),
    ],
    follow: { rest: noSource, hold: true, stops: noteStops, at: notesAt },
    build: (env) =>
      single(
        env,
        "runo-vocoder",
        (p) => ({
          ...Object.fromEntries(["notes", "chord", "wave", "bands", "low", "high", "shift"].map((key) => [key, v(p, key)])),
          ...shares(p, ["focus", "detune", "breath", "sharp", "spread", "level", "dry"]),
          root: v(p, "root") < 1 ? env.key().root : v(p, "root") - 1,
          octave: v(p, "octave") - 3,
          attack: v(p, "attack") / 1000,
          release: v(p, "release") / 1000,
          glide: v(p, "glide") / 1000,
          wet: share(p, "mix"),
        }),
        Array.from({ length: 8 }, (_, i) => `n${i + 1}`),
      ),
  },
  {
    type: "synthesize",
    name: "Synthesize",
    blurb: "Turns the voice into a synth that plays every note you sing.",
    words: "synth voice to synth pitch follow lead bass supersaw synthesizer",
    category: "Voice",
    wide: true,
    params: [
      choice("wave", "Wave", ["Saw", "Square", "Thin pulse", "Triangle", "Sine"], 0),
      choice("octave", "Octave", ["3 down", "2 down", "1 down", "As sung", "1 up", "2 up", "3 up"], 3),
      inKey,
      pct("snap", "Snap", 100),
      { key: "glide", label: "Glide", min: 0, max: 500, value: 20, unit: "ms" },
      { key: "unison", label: "Unison", min: 1, max: 7, value: 5, step: 1 },
      pct("detune", "Detune", 30),
      pct("width", "Width", 70),
      pct("sub", "Sub", 20),
      pct("fifth", "Fifth", 0),
      pct("noise", "Noise", 0),
      hz("cutoff", "Cutoff", 60, 18000, 2600),
      pct("bite", "Resonance", 20),
      pct("open", "Filter Move", 40),
      ms("attack", "Attack", 1, 1000, 5),
      ms("release", "Release", 5, 3000, 120),
      pct("sense", "Sensitivity", 60),
      pct("follow", "Dynamics", 70),
      pct("drive", "Drive", 0),
      pct("dry", "Original", 0),
      pct("mix", "Synth", 100),
    ],
    lag: () => synthLag,
    build: (env) =>
      single(env, "runo-synthesize", (p) => ({
        ...shares(p, ["snap", "detune", "width", "sub", "fifth", "noise", "bite", "open", "follow", "drive", "dry"]),
        wave: v(p, "wave"),
        octave: v(p, "octave") - 3,
        unison: v(p, "unison"),
        cutoff: v(p, "cutoff"),
        glide: v(p, "glide") / 1000,
        attack: v(p, "attack") / 1000,
        release: v(p, "release") / 1000,
        gate: 0.12 * Math.pow(1 - share(p, "sense"), 3),
        scale: maskOf(env, p),
        wet: share(p, "mix"),
      })),
  },
  {
    type: "hypervoice",
    name: "Hyper Voice",
    blurb: "The pitched up, glossy hyperpop voice in one place.",
    words: "hyperpop nightcore chipmunk pitch up formant autotune gloss",
    category: "Hyperpop and Glitch",
    wide: true,
    params: [
      inKey,
      transpose("pitch", "Pitch", 24, 3),
      transpose("formant", "Formant", 12, 3),
      pct("snap", "Hard Tune", 100),
      pct("double", "Double", 40),
      pct("octave", "Octave Up", 15),
      pct("shine", "Shine", 40),
      pct("crunch", "Crunch", 20),
      pct("mix", "Mix", 100),
    ],
    lag: () => tuneLag,
    build: (env) => single(env, "runo-hyper", (p) => ({ ...shares(p, ["snap", "double", "octave", "shine", "crunch", "mix"]), pitch: v(p, "pitch"), formant: v(p, "formant"), scale: maskOf(env, p) })),
  },
];
