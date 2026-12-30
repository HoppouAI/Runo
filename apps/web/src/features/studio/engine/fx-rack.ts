import { choice, decibels, divisionLength, divisions, divisionSeconds, gainNode, hz, pct, setParam, syncedShape, worklet, workletParam, type FxDef, type FxEnv, type FxNode, type FxValues } from "./fx-core";

const v = (values: FxValues, key: string) => values[key] ?? 0;

function rack({ ctx }: FxEnv, name: string, map: (values: FxValues) => Record<string, number>): FxNode {
  const node = worklet(ctx, name);
  return {
    input: node,
    output: node,
    update: (values, now) => {
      for (const [key, value] of Object.entries(map(values))) workletParam(node, key, value, now);
    },
  };
}

export const hallTail = (size: number) => 0.3 + 1.25 * Math.pow(size / 10, 1.25);
export const pedalBands = [100, 200, 400, 800, 1600, 3200, 6400];
export const harmonyVoices: [key: string, label: string][] = [["octaveDown", "Octave Down"], ["fifthDown", "Fifth Down"], ["fourthDown", "Fourth Down"], ["fourthUp", "Fourth Up"], ["fifthUp", "Fifth Up"], ["octaveUp", "Octave Up"]];

export const rackFx: FxDef[] = [
  {
    type: "hush",
    name: "Vocal De-Esser",
    blurb: "Turns the whole voice down for a moment on harsh S sounds.",
    category: "Clean Up",
    params: [decibels("threshold", "Threshold", -60, 0, -20), hz("frequency", "Frequency", 1000, 16000, 9000)],
    build: (env) => rack(env, "runo-hush", (p) => ({ threshold: v(p, "threshold"), frequency: v(p, "frequency") })),
  },
  {
    type: "pedaleq",
    name: "Pedal EQ",
    blurb: "Wide sliders that get narrower the harder you push them.",
    category: "EQ",
    params: [...pedalBands.map((f) => decibels(`b${f}`, f >= 1000 ? `${f / 1000}k` : String(f), -15, 15, 0)), decibels("level", "Level", -15, 15, 0)],
    build: (env) => rack(env, "runo-pedal", (p) => ({ ...Object.fromEntries(pedalBands.map((f, i) => [`s${i + 1}`, v(p, `b${f}`)])), level: v(p, "level") })),
  },
  {
    type: "tape",
    name: "Tape Machine",
    blurb: "Clean when quiet, rounds off the loud parts.",
    category: "Amp and Distortion",
    params: [decibels("drive", "Drive", 0, 18, 4), pct("bias", "Bias", 80), { key: "speed", label: "Speed", min: 3.75, max: 30, value: 13, log: true }, decibels("level", "Level", -15, 15, 0)],
    build: (env) =>
      rack(env, "runo-tape", (p) => {
        const bias = v(p, "bias") / 100;
        const speed = v(p, "speed");
        const drop = -1.645 * Math.pow(Math.max(0, 30 / speed - 1), 0.674);
        const dip = 1.094 * drop * Math.pow(bias, 0.227);
        return {
          push: v(p, "drive"),
          roof: 0.84 * Math.pow(10, -0.461 * Math.pow(bias, 2.265)),
          level: v(p, "level"),
          body: 3.4 * Math.pow(bias, 5.4) * Math.pow(10, (Math.min(12, v(p, "drive")) - 8) / 10),
          knee: (1234 * Math.pow(speed / 8, 0.789)) / (1 + 7.1 * Math.pow(bias, 1.64)),
          drop: drop + dip,
          rise: 2792 * Math.pow(speed / 8, 0.089),
          lift: -dip,
        };
      }),
  },
  {
    type: "press",
    name: "Auto Compressor",
    blurb: "Looks a moment ahead and brings the loudness back up on its own.",
    category: "Dynamics",
    params: [
      decibels("threshold", "Threshold", -60, 0, -18),
      { key: "ratio", label: "Ratio", min: 1, max: 20, value: 6, unit: ":1", log: true },
      { key: "attack", label: "Attack", min: 1, max: 1000, value: 18, unit: "ms", log: true },
      { key: "release", label: "Release", min: 1, max: 1000, value: 220, unit: "ms", log: true },
      decibels("knee", "Knee", 0, 20, 6),
      pct("mix", "Mix", 100),
    ],
    lag: () => 0.006,
    build: (env) => rack(env, "runo-press", (p) => ({ threshold: v(p, "threshold"), ratio: v(p, "ratio"), attack: v(p, "attack") / 1000, release: v(p, "release") / 1000, knee: v(p, "knee"), mix: v(p, "mix") / 100 })),
  },
  {
    type: "wideecho",
    name: "Wide Echo",
    blurb: "Filtered repeats that smear out to the sides.",
    category: "Delay",
    params: [
      choice("time", "Time", [...divisions, "Free"], 4),
      { key: "free", label: "Free Time", min: 10, max: 4000, value: 450, unit: "ms", log: true },
      pct("feedback", "Feedback", 20),
      hz("low", "Low Cut", 20, 1200, 50),
      hz("high", "High Cut", 400, 20000, 16000),
      pct("spread", "Spread", 50),
      pct("tap", "Early Tap", 0),
      pct("dry", "Original", 100),
      pct("mix", "Mix", 35),
    ],
    build: (env) =>
      rack(env, "runo-echo", (p) => ({
        time: Math.min(4, v(p, "time") > divisions.length - 0.5 ? v(p, "free") / 1000 : divisionSeconds(v(p, "time"), env.bpm())),
        feedback: (v(p, "feedback") / 100) * 0.95,
        low: v(p, "low"),
        high: v(p, "high"),
        spread: v(p, "spread") / 100,
        tap: v(p, "tap") / 100,
        dry: v(p, "dry") / 100,
        wet: v(p, "mix") / 100,
      })),
  },
  {
    type: "crossecho",
    name: "Cross Echo",
    blurb: "Left and right repeat at their own time and feed each other.",
    category: "Delay",
    params: [
      choice("time", "Left Time", [...divisions, "Free"], 2),
      { key: "free", label: "Free Left Time", min: 10, max: 4000, value: 350, unit: "ms", log: true },
      { key: "gap", label: "Right Comes Later By", min: 0, max: 4000, value: 250, unit: "ms" },
      pct("feedback", "Feedback", 35),
      hz("tone", "Tone", 300, 16000, 9000),
      pct("spread", "Spread", 100),
      pct("mix", "Mix", 35),
    ],
    build: (env) =>
      rack(env, "runo-bounce", (p) => ({
        time: Math.min(4, v(p, "time") > divisions.length - 0.5 ? v(p, "free") / 1000 : divisionSeconds(v(p, "time"), env.bpm())),
        gap: v(p, "gap") / 1000,
        feedback: (v(p, "feedback") / 100) * 0.95,
        tone: v(p, "tone"),
        spread: v(p, "spread") / 100,
        dry: Math.cos((v(p, "mix") * Math.PI) / 200),
        wet: Math.sin((v(p, "mix") * Math.PI) / 200),
      })),
  },
  {
    type: "hall",
    name: "Deep Space",
    blurb: "Long and smooth, from dark to bright.",
    category: "Reverb",
    params: [pct("size", "Size", 45), pct("color", "Color", 60), pct("mix", "Mix", 40)],
    build: (env) => rack(env, "runo-hall", (p) => ({ size: v(p, "size") / 10, color: v(p, "color") / 10, wet: v(p, "mix") / 100, dry: 1 - v(p, "mix") / 200 })),
  },
  {
    type: "autopan",
    name: "Auto Pan",
    blurb: "Drifts from side to side in time.",
    category: "Rhythmic",
    params: [choice("time", "Time", [...divisions, "Free"], 7), pct("depth", "Depth", 70), { key: "rate", label: "Free Speed", min: 0.05, max: 12, value: 0.5, unit: "Hz", log: true }, choice("style", "Style", ["Sweep", "Duck Sides"], 0)],
    build: (env) => {
      const { ctx } = env;
      const input = gainNode(ctx);
      const panner = ctx.createStereoPanner();
      const split = ctx.createChannelSplitter(2);
      const merge = ctx.createChannelMerger(2);
      const sides = [gainNode(ctx), gainNode(ctx)] as const;
      input.connect(panner).connect(split);
      sides.forEach((side, i) => split.connect(side, i).connect(merge, 0, i));
      const sweep = syncedShape(env, [{ param: panner.pan }], (x) => Math.sin(x * 2 * Math.PI));
      const ducks = sides.map((side, i) => syncedShape(env, [{ param: side.gain }], (x) => -Math.max(0, (i === 0 ? 1 : -1) * Math.cos(x * 2 * Math.PI))));
      const shapes = [sweep, ...ducks];
      return {
        input,
        output: merge,
        update: (p, now) => {
          const free = v(p, "time") > divisions.length - 0.5;
          const ducking = v(p, "style") > 0.5;
          input.channelCountMode = ducking ? "explicit" : "max";
          shapes.forEach((shape, i) => {
            shape.setBeats(free ? env.bpm() / 60 / v(p, "rate") : divisionLength(v(p, "time")));
            setParam(shape.depth, ducking === i > 0 ? v(p, "depth") / 100 : 0, now);
          });
        },
        sync: (time, beat) => shapes.forEach((s) => s.sync(time, beat)),
        stop: () => shapes.forEach((s) => s.stop()),
      };
    },
  },
  {
    type: "harmony",
    name: "Interval Stacker",
    words: "harmonizer harmony",
    blurb: "Stacks fourths, fifths and octaves on top.",
    category: "Pitch",
    params: [...harmonyVoices.map(([key, label]) => pct(key, label, key === "fifthDown" ? 40 : key === "octaveDown" ? 30 : 0)), pct("dry", "Original", 80)],
    build: (env) => rack(env, "runo-choir", (p) => ({ ...Object.fromEntries(harmonyVoices.map(([key], i) => [`v${i + 1}`, v(p, key) / 100])), dry: v(p, "dry") / 100 })),
  },
];
