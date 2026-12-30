import { choice, pct, setParam, worklet, workletParam, type FxDef, type FxEnv, type FxNode, type FxValues } from "./fx-core";

const sizes: [name: string, beats: number][] = [["1/32", 0.125], ["1/16T", 1 / 6], ["1/16", 0.25], ["1/8T", 1 / 3], ["1/8", 0.5], ["1/8D", 0.75], ["1/4", 1], ["1/2", 2]];
const fresh = [1, 2, 4, 8, 16, 32];
const loops = [0, 4, 8, 16, 32];
const v = (p: FxValues, key: string) => p[key] ?? 0;
const share = (p: FxValues, key: string) => v(p, key) / 100;
const at = (list: number[], index: number) => list[Math.round(index)] ?? list[0] ?? 0;

export function onTheBeat({ ctx, bpm }: FxEnv, name: string, read: (p: FxValues) => Record<string, number>): FxNode {
  const node = worklet(ctx, name);
  const zero = node.parameters.get("zero") as AudioParam;
  const spb = () => 60 / bpm();
  return {
    input: node,
    output: node,
    update: (p, now) => {
      setParam(node.parameters.get("spb") as AudioParam, spb(), null);
      for (const [key, value] of Object.entries(read(p))) workletParam(node, key, value, now);
    },
    sync: (time, beat) => {
      zero.cancelScheduledValues(Math.max(0, time));
      zero.setValueAtTime(time - beat * spb(), Math.max(0, time));
    },
    stop: () => zero.cancelScheduledValues(ctx.currentTime),
  };
}

const inKey = choice("notes", "Notes", ["In the song key", "Every semitone"], 0);
const variation = { key: "vary", label: "Variation", min: 1, max: 64, value: 1, step: 1 };
export const transpose = (key: string, label: string, reach: number, value = 0) => ({ key, label, min: -reach, max: reach, value, unit: "st" as const });

export const chopFx: FxDef[] = [
  {
    type: "chop",
    name: "Voice Chop",
    blurb: "Cuts the voice into pieces on the beat and plays them back as a melody.",
    words: "vocal chop slice stutter sampler cut edm future bass hook melody",
    category: "Voice",
    wide: true,
    params: [
      choice("size", "Chop Size", sizes.map(([name]) => name), 4),
      choice("fresh", "New Piece Every", fresh.map((n) => (n === 1 ? "Chop" : `${n} chops`)), 2),
      choice("rhythm", "Rhythm", ["Straight", "Off Beat", "Dotted", "Tresillo", "Gallop", "Build Up", "Triplet Skip", "Bounce", "Random"], 0),
      choice("melody", "Melody", ["Stays Flat", "Octaves", "Fifths", "Arp Up", "Arp Down", "Arp Up and Down", "Falling", "Climbing", "Hook One", "Hook Two", "Hook Three", "Random"], 8),
      inKey,
      transpose("pitch", "Pitch", 24),
      pct("gate", "Length", 80),
      { key: "smooth", label: "Smooth", min: 0.5, max: 100, value: 4, unit: "ms", log: true },
      pct("reverse", "Reverse", 0),
      pct("skip", "Skip", 0),
      pct("swing", "Swing", 0),
      pct("spread", "Spread", 30),
      pct("crunch", "Crunch", 0),
      variation,
      pct("dry", "Original", 0),
      pct("mix", "Chops", 100),
    ],
    build: (env) =>
      onTheBeat(env, "runo-chop", (p) => ({
        size: at(sizes.map(([, beats]) => beats), v(p, "size")),
        fresh: at(fresh, v(p, "fresh")),
        rhythm: v(p, "rhythm"),
        melody: v(p, "melody"),
        pitch: v(p, "pitch"),
        gate: share(p, "gate"),
        smooth: v(p, "smooth") / 1000,
        reverse: share(p, "reverse"),
        skip: share(p, "skip"),
        swing: share(p, "swing"),
        spread: share(p, "spread"),
        crunch: share(p, "crunch"),
        vary: v(p, "vary"),
        scale: v(p, "notes") === 0 ? env.key().mask : 4095,
        dry: share(p, "dry"),
        wet: share(p, "mix"),
      })),
  },
  {
    type: "glitch",
    name: "Glitchcore Chop",
    blurb: "Stutters, rolls, tape stops, crushed bits and pitch jumps that land on the beat.",
    words: "vocal voice chop glitch core glitchcore hyperpop stutter repeat bitcrush random buffer",
    category: "Hyperpop and Glitch",
    wide: true,
    params: [
      choice("size", "Grid", sizes.map(([name]) => name), 4),
      choice("loops", "Pattern Repeats", ["Never", "Every bar", "Every 2 bars", "Every 4 bars", "Every 8 bars"], 2),
      inKey,
      pct("chance", "How Often", 60),
      pct("stutter", "Stutter", 80),
      pct("roll", "Rolls", 35),
      pct("reverse", "Reverse", 30),
      pct("jump", "Pitch Jump", 50),
      pct("tape", "Tape Stop", 25),
      pct("crush", "Crushed", 30),
      pct("gap", "Gaps", 15),
      { key: "range", label: "Jump Range", min: 0, max: 24, value: 12, unit: "st" },
      pct("speed", "Speed", 50),
      pct("crunch", "Crunch", 15),
      pct("spread", "Spread", 40),
      pct("gate", "Length", 100),
      variation,
      pct("dry", "Original", 0),
      pct("mix", "Glitched", 100),
    ],
    build: (env) =>
      onTheBeat(env, "runo-glitch", (p) => ({
        size: at(sizes.map(([, beats]) => beats), v(p, "size")),
        loops: at(loops, v(p, "loops")),
        range: v(p, "range"),
        vary: v(p, "vary"),
        scale: v(p, "notes") === 0 ? env.key().mask : 4095,
        dry: share(p, "dry"),
        wet: share(p, "mix"),
        ...Object.fromEntries(["chance", "stutter", "roll", "reverse", "jump", "tape", "crush", "gap", "speed", "crunch", "spread", "gate"].map((key) => [key, share(p, key)])),
      })),
  },
];
