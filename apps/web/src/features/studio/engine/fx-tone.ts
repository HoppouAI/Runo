import { chain, choice, convolver, decibels, dryWet, filterNode, gainNode, headroom, hz, impulse, limiterLag, pct, setParam, shaperCurve, shaperLag, worklet, workletParam, type FxDef, type FxEnv, type FxNode, type FxValues, type Wave } from "./fx-core";

const v = (values: FxValues, key: string) => values[key] ?? 0;
const lin = (db: number) => Math.pow(10, db / 20);

function dynamics(env: FxEnv, map: (values: FxValues) => Record<string, number>): FxNode {
  const node = worklet(env.ctx, "runo-dynamics");
  return {
    input: node,
    output: node,
    update: (values, now) => {
      for (const [name, value] of Object.entries(map(values))) workletParam(node, name, value, now);
    },
  };
}

function drive(env: FxEnv, wave: Wave, before: BiquadFilterNode[], after: BiquadFilterNode[], cab = false) {
  const { ctx } = env;
  const shaper = ctx.createWaveShaper();
  shaper.oversample = "4x";
  const tone = filterNode(ctx, "lowpass", 8000);
  const level = gainNode(ctx);
  const nodes: AudioNode[] = [gainNode(ctx), ...before, shaper, ...after, tone];
  if (cab) nodes.push(filterNode(ctx, "highpass", 80), filterNode(ctx, "peaking", 2600, 0.9, 4), filterNode(ctx, "lowpass", 5200, 0.9), filterNode(ctx, "lowpass", 6500, 0.6));
  const wet = chain(...nodes, level);
  return { ...wet, shaper, tone, level, wave };
}

const graphicBands = [60, 150, 400, 1000, 2500, 6000, 12000];
const ampNames = ["Clean", "Crunch", "Lead", "Heavy"];

export const toneFx: FxDef[] = [
  {
    type: "air",
    name: "Air",
    blurb: "Opens up the highs.",
    category: "One Knob",
    params: [pct("amount", "Amount", 50)],
    build: ({ ctx }) => {
      const shelf = filterNode(ctx, "highshelf", 7500);
      const presence = filterNode(ctx, "peaking", 3800, 0.7);
      return {
        ...chain(presence, shelf),
        update: (p, now) => {
          setParam(shelf.gain, v(p, "amount") * 0.12, now);
          setParam(presence.gain, v(p, "amount") * 0.03, now);
        },
      };
    },
  },
  {
    type: "weight",
    name: "Low End",
    blurb: "Fuller, warmer lows.",
    category: "One Knob",
    params: [pct("amount", "Amount", 50)],
    build: ({ ctx }) => {
      const shelf = filterNode(ctx, "lowshelf", 110);
      const mud = filterNode(ctx, "peaking", 320, 0.9);
      return {
        ...chain(shelf, mud),
        update: (p, now) => {
          setParam(shelf.gain, v(p, "amount") * 0.11, now);
          setParam(mud.gain, v(p, "amount") * -0.03, now);
        },
      };
    },
  },
  {
    type: "even",
    name: "Even Out",
    blurb: "Keeps quiet and loud parts closer together.",
    category: "One Knob",
    params: [pct("amount", "Amount", 50)],
    build: (env) => dynamics(env, (p) => ({ threshold: -12 - v(p, "amount") * 0.24, ratio: 1.5 + v(p, "amount") * 0.035, knee: 12, attack: 0.018, release: 0.25, makeup: v(p, "amount") * 0.09 })),
  },
  {
    type: "snap",
    name: "Snap",
    blurb: "Tight and energetic.",
    category: "One Knob",
    params: [pct("amount", "Amount", 50)],
    build: ({ ctx }) => {
      const transient = worklet(ctx, "runo-transient");
      const squeeze = worklet(ctx, "runo-dynamics");
      return {
        ...chain(transient, squeeze),
        update: (p, now) => {
          const a = v(p, "amount") / 100;
          workletParam(transient, "attack", a * 0.8, now);
          workletParam(squeeze, "threshold", -14 - a * 10, now);
          workletParam(squeeze, "ratio", 1.5 + a * 3, now);
          workletParam(squeeze, "attack", 0.03, now);
          workletParam(squeeze, "release", 0.09, now);
          workletParam(squeeze, "makeup", a * 5, now);
        },
      };
    },
  },
  {
    type: "warmth",
    name: "Warmth",
    blurb: "Soft tape style saturation.",
    category: "One Knob",
    params: [pct("amount", "Amount", 40)],
    lag: shaperLag,
    build: ({ ctx }) => {
      const shaper = ctx.createWaveShaper();
      shaper.oversample = "4x";
      const top = filterNode(ctx, "highshelf", 9000);
      const bump = filterNode(ctx, "peaking", 95, 0.8);
      const level = gainNode(ctx);
      return {
        ...chain(gainNode(ctx, 1 / headroom), shaper, top, bump, level),
        update: (p, now) => {
          const a = v(p, "amount") / 100;
          shaper.curve = shaperCurve("roomy", a);
          setParam(level.gain, headroom * (1 + a * 0.5), now);
          setParam(top.gain, -a * 4, now);
          setParam(bump.gain, a * 3, now);
        },
      };
    },
  },
  {
    type: "gate",
    name: "Noise Gate",
    blurb: "Mutes hiss and room noise between phrases.",
    category: "Clean Up",
    params: [decibels("threshold", "Threshold", -80, 0, -45), { key: "attack", label: "Attack", min: 0.1, max: 50, value: 3, unit: "ms" }, { key: "release", label: "Release", min: 10, max: 2000, value: 150, unit: "ms", log: true }, pct("fade", "Soft Edge", 0)],
    build: (env) => dynamics(env, (p) => ({ gate: 1, threshold: v(p, "threshold"), attack: v(p, "attack") / 1000, release: v(p, "release") / 1000, soft: v(p, "fade") / 100 })),
  },
  {
    type: "deess",
    name: "De-Esser",
    blurb: "Softens harsh S sounds.",
    category: "Clean Up",
    params: [pct("amount", "Amount", 60), decibels("threshold", "Threshold", -60, 0, -34), hz("frequency", "Frequency", 2500, 11000, 5800)],
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-deess");
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "amount", v(p, "amount") / 100, now);
          workletParam(node, "threshold", v(p, "threshold"), now);
          workletParam(node, "frequency", v(p, "frequency"), now);
        },
      };
    },
  },
  {
    type: "compressor",
    name: "Compressor",
    blurb: "Full control over the dynamics.",
    category: "Dynamics",
    params: [
      decibels("threshold", "Threshold", -90, 0, -22),
      { key: "ratio", label: "Ratio", min: 1, max: 20, value: 4, unit: ":1", log: true },
      { key: "attack", label: "Attack", min: 0.1, max: 200, value: 10, unit: "ms", log: true },
      { key: "release", label: "Release", min: 10, max: 2000, value: 140, unit: "ms", log: true },
      decibels("knee", "Knee", 0, 24, 6),
      decibels("makeup", "Gain", -18, 36, 3),
      pct("mix", "Mix", 100),
      choice("feel", "Style", ["Tight", "Smooth"], 0),
    ],
    build: (env) => dynamics(env, (p) => ({ glide: v(p, "feel"), threshold: v(p, "threshold"), ratio: v(p, "ratio"), attack: v(p, "attack") / 1000, release: v(p, "release") / 1000, knee: v(p, "knee"), makeup: v(p, "makeup"), mix: v(p, "mix") / 100 })),
  },
  {
    type: "shaper",
    name: "Transient Shaper",
    blurb: "More or less hit, more or less tail.",
    category: "Dynamics",
    params: [{ key: "attack", label: "Attack", min: -100, max: 100, value: 30, unit: "%" }, { key: "sustain", label: "Sustain", min: -100, max: 100, value: 0, unit: "%" }, decibels("gain", "Gain", -12, 12, 0)],
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-transient");
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "attack", v(p, "attack") / 100, now);
          workletParam(node, "sustain", v(p, "sustain") / 100, now);
          workletParam(node, "gain", v(p, "gain"), now);
        },
      };
    },
  },
  {
    type: "multiband",
    name: "3 Band Compressor",
    blurb: "Compresses lows, mids and highs on their own.",
    category: "Dynamics",
    params: [pct("low", "Low", 40), pct("mid", "Mid", 35), pct("high", "High", 40), decibels("gain", "Gain", -12, 12, 0)],
    build: ({ ctx }) => {
      const input = gainNode(ctx);
      const output = gainNode(ctx);
      const cuts: [BiquadFilterType, number][][] = [
        [["lowpass", 180], ["lowpass", 180]],
        [["highpass", 180], ["highpass", 180], ["lowpass", 3200], ["lowpass", 3200]],
        [["highpass", 3200], ["highpass", 3200]],
      ];
      const bands = cuts.map((filters) => {
        const squeeze = worklet(ctx, "runo-dynamics");
        chain(input, ...filters.map(([type, f]) => filterNode(ctx, type, f)), squeeze, output);
        return squeeze;
      });
      return {
        input,
        output,
        update: (p, now) => {
          ["low", "mid", "high"].forEach((key, i) => {
            const a = v(p, key) / 100;
            const band = bands[i] as AudioWorkletNode;
            workletParam(band, "threshold", -16 - a * 18, now);
            workletParam(band, "ratio", 1 + a * 5, now);
            workletParam(band, "attack", [0.03, 0.012, 0.004][i] as number, now);
            workletParam(band, "release", [0.25, 0.15, 0.09][i] as number, now);
            workletParam(band, "makeup", a * 6, now);
          });
          setParam(output.gain, lin(v(p, "gain")), now);
        },
      };
    },
  },
  {
    type: "limiter",
    name: "Limiter",
    blurb: "Stops peaks and pushes the level up.",
    category: "Dynamics",
    params: [decibels("drive", "Drive", 0, 24, 3), decibels("ceiling", "Ceiling", -12, 0, -1), { key: "release", label: "Release", min: 10, max: 1000, value: 80, unit: "ms", log: true }],
    lag: () => limiterLag,
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-limiter");
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "drive", v(p, "drive"), now);
          workletParam(node, "ceiling", v(p, "ceiling"), now);
          workletParam(node, "release", v(p, "release") / 1000, now);
        },
      };
    },
  },
  {
    type: "eq3",
    name: "3 Band EQ",
    blurb: "Lows, mids and highs, with a movable mid.",
    category: "EQ",
    params: [
      decibels("low", "Low", -30, 30, 0),
      decibels("mid", "Mid", -30, 30, 0),
      decibels("high", "High", -30, 30, 0),
      hz("sweep", "Mid Frequency", 100, 8000, 1000),
      hz("cut", "Low Cut", 20, 500, 20),
      { key: "width", label: "Mid Sharpness", min: 0.3, max: 6, value: 0.8, log: true },
      hz("under", "Low Below", 60, 500, 160),
      hz("over", "High Above", 2000, 12000, 5000),
    ],
    build: ({ ctx }) => {
      const cut = filterNode(ctx, "highpass", 20);
      const low = filterNode(ctx, "lowshelf", 160);
      const mid = filterNode(ctx, "peaking", 1000, 0.8);
      const high = filterNode(ctx, "highshelf", 5000);
      return {
        ...chain(cut, low, mid, high),
        update: (p, now) => {
          setParam(cut.frequency, v(p, "cut"), now);
          setParam(low.gain, v(p, "low"), now);
          setParam(mid.gain, v(p, "mid"), now);
          setParam(mid.frequency, v(p, "sweep"), now);
          setParam(mid.Q, v(p, "width"), now);
          setParam(high.gain, v(p, "high"), now);
          setParam(low.frequency, v(p, "under"), now);
          setParam(high.frequency, v(p, "over"), now);
        },
      };
    },
  },
  {
    type: "graphic",
    name: "Graphic EQ",
    blurb: "Seven sliders from low to high.",
    category: "EQ",
    params: [...graphicBands.map((f) => decibels(`b${f}`, f >= 1000 ? `${f / 1000}k` : String(f), -15, 15, 0)), decibels("level", "Level", -15, 15, 0)],
    build: ({ ctx }) => {
      const filters = graphicBands.map((f, i) => filterNode(ctx, i === 0 ? "lowshelf" : i === graphicBands.length - 1 ? "highshelf" : "peaking", f, 1.1));
      const level = gainNode(ctx);
      return {
        ...chain(...filters, level),
        update: (p, now) => {
          filters.forEach((f, i) => setParam(f.gain, v(p, `b${graphicBands[i]}`), now));
          setParam(level.gain, lin(v(p, "level")), now);
        },
      };
    },
  },
  {
    type: "filter",
    name: "Filter",
    blurb: "Cuts, or boosts one spot with Bell and the shelves.",
    category: "EQ",
    params: [choice("mode", "Mode", ["Low Pass", "High Pass", "Band Pass", "Notch", "Bell", "Low Shelf", "High Shelf"], 0), hz("cutoff", "Cutoff", 40, 18000, 2000), { key: "resonance", label: "Resonance", min: 0.3, max: 18, value: 1, log: true }, decibels("gain", "Bell and Shelf Gain", -24, 24, 0), choice("slope", "Slope", ["Gentle", "Steep"], 1)],
    build: ({ ctx }) => {
      const a = filterNode(ctx, "lowpass", 2000);
      const b = filterNode(ctx, "lowpass", 2000);
      return {
        ...chain(a, b),
        update: (p, now) => {
          const mode = Math.round(v(p, "mode"));
          const type = (["lowpass", "highpass", "bandpass", "notch", "peaking", "lowshelf", "highshelf"] as const)[mode] ?? "lowpass";
          a.type = type;
          b.type = mode > 3 || v(p, "slope") < 0.5 ? "peaking" : type;
          for (const f of [a, b]) setParam(f.frequency, v(p, "cutoff"), now);
          setParam(a.gain, mode > 3 ? v(p, "gain") : 0, now);
          setParam(a.Q, v(p, "resonance"), now);
          setParam(b.Q, 0.6, now);
        },
      };
    },
  },
  {
    type: "drive",
    name: "Drive",
    blurb: "From a little edge to thick overdrive.",
    category: "Amp and Distortion",
    params: [pct("drive", "Drive", 35), hz("tone", "Tone", 400, 16000, 7000), decibels("level", "Level", -24, 12, -4), pct("mix", "Mix", 100)],
    lag: shaperLag,
    build: (env) => {
      const d = drive(env, "tube", [filterNode(env.ctx, "highpass", 40)], []);
      const mix = dryWet(env.ctx, d.input, d.output, shaperLag());
      return {
        input: mix.input,
        output: mix.output,
        update: (p, now) => {
          d.shaper.curve = shaperCurve(d.wave, Math.pow(v(p, "drive") / 100, 1.6));
          setParam(d.tone.frequency, v(p, "tone"), now);
          setParam(d.level.gain, lin(v(p, "level")), now);
          mix.mix(v(p, "mix") / 100, now);
        },
      };
    },
  },
  {
    type: "fuzz",
    name: "Fuzz",
    blurb: "Thick, buzzing and rude.",
    category: "Amp and Distortion",
    params: [pct("fuzz", "Fuzz", 60), hz("tone", "Tone", 400, 12000, 3500), decibels("level", "Level", -24, 12, -10)],
    lag: shaperLag,
    build: (env) => {
      const d = drive(env, "fuzz", [filterNode(env.ctx, "highpass", 70)], [filterNode(env.ctx, "peaking", 700, 0.8, -5)]);
      return {
        input: d.input,
        output: d.output,
        update: (p, now) => {
          d.shaper.curve = shaperCurve(d.wave, v(p, "fuzz") / 100);
          setParam(d.tone.frequency, v(p, "tone"), now);
          setParam(d.level.gain, lin(v(p, "level")), now);
        },
      };
    },
  },
  {
    type: "amp",
    name: "Guitar Amp",
    blurb: "Amp and speaker in one, four voices.",
    category: "Amp and Distortion",
    params: [choice("model", "Model", ampNames, 1), pct("gain", "Gain", 45), decibels("bass", "Bass", -12, 12, 0), decibels("middle", "Middle", -12, 12, 0), decibels("treble", "Treble", -12, 12, 0), decibels("level", "Level", -24, 12, -4)],
    lag: shaperLag,
    build: (env) => {
      const { ctx } = env;
      const tight = filterNode(ctx, "highpass", 90);
      const push = filterNode(ctx, "peaking", 800, 0.7, 4);
      const bass = filterNode(ctx, "lowshelf", 150);
      const middle = filterNode(ctx, "peaking", 650, 0.8);
      const treble = filterNode(ctx, "highshelf", 2800);
      const d = drive(env, "tube", [tight, push], [bass, middle, treble], true);
      return {
        input: d.input,
        output: d.output,
        update: (p, now) => {
          const model = Math.round(v(p, "model"));
          const amount = v(p, "gain") / 100;
          d.shaper.curve = shaperCurve(model === 3 ? "hard" : model === 0 ? "tanh" : "tube", amount * ([0.05, 0.35, 0.8, 1.4][model] ?? 0.3));
          setParam(tight.frequency, [60, 90, 120, 160][model] ?? 90, now);
          setParam(bass.gain, v(p, "bass"), now);
          setParam(middle.gain, v(p, "middle") + (model === 3 ? -5 : 0), now);
          setParam(treble.gain, v(p, "treble"), now);
          setParam(d.level.gain, lin(v(p, "level") - ([0, 3, 6, 8][model] ?? 0)), now);
        },
      };
    },
  },
  {
    type: "cab",
    name: "Speaker Cab",
    blurb: "Makes a direct guitar sound like a miked speaker.",
    category: "Amp and Distortion",
    params: [choice("size", "Size", ["Small", "Medium", "Large"], 1), pct("room", "Room", 15)],
    build: ({ ctx }) => {
      const low = filterNode(ctx, "highpass", 80);
      const bump = filterNode(ctx, "peaking", 130, 1.2, 3);
      const bite = filterNode(ctx, "peaking", 2800, 1, 4);
      const top = filterNode(ctx, "lowpass", 5000, 0.9);
      const room = convolver(ctx);
      room.buffer = impulse(ctx, 0.3, 0.5);
      const cab = chain(low, bump, bite, top);
      const mix = dryWet(ctx, room, room);
      cab.output.connect(mix.input);
      return {
        input: cab.input,
        output: mix.output,
        update: (p, now) => {
          const size = Math.round(v(p, "size"));
          setParam(low.frequency, [120, 85, 65][size] ?? 85, now);
          setParam(bump.frequency, [200, 130, 95][size] ?? 130, now);
          setParam(top.frequency, [6200, 5000, 4300][size] ?? 5000, now);
          mix.send(v(p, "room") / 100, now);
        },
      };
    },
  },
  {
    type: "crush",
    name: "Bitcrusher",
    blurb: "Old sampler and game console grit.",
    category: "Amp and Distortion",
    params: [{ key: "bits", label: "Bits", min: 1, max: 16, value: 8 }, pct("rate", "Sample Rate", 30), pct("mix", "Mix", 100)],
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-crush");
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "bits", v(p, "bits"), now);
          workletParam(node, "rate", Math.max(0.01, (v(p, "rate") / 100) ** 1.5), now);
          workletParam(node, "mix", v(p, "mix") / 100, now);
        },
      };
    },
  },
  {
    type: "gain",
    name: "Gain",
    blurb: "Turns it up or down, or flips the phase.",
    category: "Utility",
    params: [decibels("gain", "Gain", -36, 24, 0), choice("phase", "Phase", ["Normal", "Flipped"], 0)],
    build: ({ ctx }) => {
      const node = gainNode(ctx);
      return { input: node, output: node, update: (p, now) => setParam(node.gain, lin(v(p, "gain")) * (v(p, "phase") > 0.5 ? -1 : 1), now) };
    },
  },
  {
    type: "width",
    name: "Stereo Width",
    blurb: "Narrower, wider or fully mono.",
    category: "Utility",
    params: [{ key: "width", label: "Width", min: 0, max: 200, value: 130, unit: "%" }],
    build: ({ ctx }) => {
      const input = gainNode(ctx);
      input.channelCount = 2;
      input.channelCountMode = "explicit";
      const split = ctx.createChannelSplitter(2);
      const merge = ctx.createChannelMerger(2);
      input.connect(split);
      const same = [gainNode(ctx), gainNode(ctx)] as const;
      const cross = [gainNode(ctx, 0), gainNode(ctx, 0)] as const;
      split.connect(same[0], 0).connect(merge, 0, 0);
      split.connect(same[1], 1).connect(merge, 0, 1);
      split.connect(cross[0], 0).connect(merge, 0, 1);
      split.connect(cross[1], 1).connect(merge, 0, 0);
      return {
        input,
        output: merge,
        update: (p, now) => {
          const w = v(p, "width") / 100;
          for (const n of same) setParam(n.gain, (1 + w) / 2, now);
          for (const n of cross) setParam(n.gain, (1 - w) / 2, now);
        },
      };
    },
  },
];
