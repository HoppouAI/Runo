import { choice, hz, pct, type FxDef, type FxValues } from "./fx-core";
import { onTheBeat, transpose } from "./fx-chop";
import { inKey, maskOf, ms, shares, tuneLag } from "./fx-sing";

const v = (p: FxValues, key: string) => p[key] ?? 0;
const noteOf = (hertz: number) => 69 + 12 * Math.log2(Math.max(1, hertz) / 440);

export const doll: FxDef = {
  type: "doll",
  name: "Broken Doll",
  blurb: "A small, flat robot voice that slides into words, cuts off dead and gets stuck.",
  words: "robot android possessed creepy horror monotone deadpan child girl glitch stutter demon ai machine",
  category: "Voice",
  wide: true,
  params: [
    choice("mode", "Voice", ["Talking", "Singing"], 0),
    choice("yours", "Your Voice", ["Find by itself", "Deep", "Medium", "High", "Child"], 0),
    inKey,
    hz("home", "Talk Pitch", 65, 1000, 330),
    pct("mood", "Expression", 35),
    transpose("shift", "Sing Shift", 24),
    pct("flat", "Flatness", 100),
    { key: "slide", label: "Slide In", min: 0, max: 12, value: 3, unit: "st" },
    ms("rise", "Slide Time", 10, 400, 70),
    pct("young", "Small Voice", 100),
    transpose("formant", "Formant", 12),
    pct("twin", "Low Twin", 0),
    pct("double", "Doubles", 0),
    pct("cut", "Hard Stops", 60),
    pct("stutter", "Gets Stuck", 30),
    { key: "repeats", label: "Repeats", min: 1, max: 8, value: 3, step: 1 },
    ms("slice", "Piece", 10, 150, 40),
    ms("every", "Gap", 30, 300, 75),
    pct("metal", "Metal", 10),
    pct("digital", "Digital", 10),
    hz("low", "Low Cut", 20, 1000, 150),
    hz("tone", "Tone", 800, 20000, 9000),
    { key: "level", label: "Level", min: 0, max: 400, value: 100, unit: "%" },
    pct("dry", "Original", 0),
    pct("mix", "Mix", 100),
  ],
  lag: () => tuneLag,
  build: (env) =>
    onTheBeat(env, "runo-doll", (p) => ({
      ...Object.fromEntries(["mode", "yours", "shift", "slide", "formant", "repeats", "low", "tone"].map((key) => [key, v(p, key)])),
      ...shares(p, ["mood", "flat", "young", "twin", "double", "cut", "stutter", "metal", "digital", "level", "dry"]),
      home: noteOf(v(p, "home")),
      rise: v(p, "rise") / 1000,
      slice: v(p, "slice") / 1000,
      every: v(p, "every") / 1000,
      wet: v(p, "mix") / 100,
      scale: maskOf(env, p),
    })),
};
