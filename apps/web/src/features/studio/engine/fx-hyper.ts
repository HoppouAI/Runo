import { choice, decibels, hz, pct, worklet, workletParam, type FxDef, type FxEnv, type FxValues } from "./fx-core";

const plain = ({ ctx }: FxEnv, name: string, read: (p: FxValues) => FxValues) => {
  const node = worklet(ctx, name);
  return {
    input: node,
    output: node,
    update: (p: FxValues, now: number | null) => {
      for (const [key, value] of Object.entries(read(p))) workletParam(node, key, value, now);
    },
  };
};
const shares = (p: FxValues, keys: string[]) => ({ ...p, ...Object.fromEntries(keys.map((key) => [key, (p[key] ?? 0) / 100])) });

export const hyperFx: FxDef[] = [
  {
    type: "blowout",
    name: "Blowout",
    blurb: "Pushes the sound far past the limit and keeps the bass solid.",
    words: "clip clipping distortion hyperpop loud destroyed digital 808 fold",
    category: "Hyperpop and Glitch",
    wide: true,
    params: [
      choice("kind", "Break Up", ["Hard clip", "Soft clip", "Fold back", "Wrap around", "Half broken"], 0),
      decibels("drive", "Drive", 0, 48, 18),
      pct("bass", "Keep Bass", 50),
      hz("split", "Bass Below", 40, 400, 120),
      hz("tone", "Tone", 800, 20000, 9000),
      pct("fizz", "Fizz", 0),
      decibels("gate", "Gate", -80, -10, -70),
      decibels("output", "Output", -36, 12, -6),
      pct("mix", "Mix", 100),
    ],
    build: (env) => plain(env, "runo-blowout", (p) => shares(p, ["bass", "fizz", "mix"])),
  },
  {
    type: "squash",
    name: "Over Squash",
    blurb: "Pulls quiet parts up and loud parts down in three bands, for that in your face sound.",
    words: "ott multiband upward compressor hyperpop glue loud bright",
    category: "Hyperpop and Glitch",
    wide: true,
    params: [
      pct("depth", "Depth", 50),
      pct("up", "Pull Up", 100),
      pct("down", "Push Down", 100),
      { key: "time", label: "Time", min: 10, max: 1000, value: 100, unit: "%", log: true },
      decibels("low", "Lows", -18, 18, 0),
      decibels("mid", "Mids", -18, 18, 0),
      decibels("high", "Highs", -18, 18, 0),
      hz("lowsplit", "Lows Below", 40, 500, 120),
      hz("highsplit", "Highs Above", 800, 8000, 2500),
      decibels("input", "Input", -24, 24, 0),
      decibels("output", "Output", -24, 24, -3),
      pct("mix", "Mix", 100),
    ],
    build: (env) => plain(env, "runo-squash", (p) => shares(p, ["depth", "up", "down", "time", "mix"])),
  },
];
