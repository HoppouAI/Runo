import { chain, choice, convolver, divisionLength, divisions, divisionSeconds, dryWet, filterNode, gainNode, hz, impulse, lfo, loopLag, pct, quantum, setParam, shaperCurve, syncedShape, worklet, workletParam, type FxDef, type FxEnv, type FxNode, type FxParam, type FxValues } from "./fx-core";

const v = (values: FxValues, key: string) => values[key] ?? 0;

function reverb(env: FxEnv, shape: (p: FxValues) => { seconds: number; tone: number; pre: number; mix: number; early?: boolean }): FxNode {
  const { ctx } = env;
  const pre = ctx.createDelay(0.5);
  const space = convolver(ctx);
  const cut = filterNode(ctx, "highpass", 160);
  const wet = chain(pre, space, cut);
  const mix = dryWet(ctx, wet.input, wet.output);
  return {
    input: mix.input,
    output: mix.output,
    update: (p, now) => {
      const s = shape(p);
      const buffer = impulse(ctx, s.seconds, s.tone, 1, s.early ?? true);
      if (space.buffer !== buffer) space.buffer = buffer;
      setParam(pre.delayTime, s.pre, now);
      mix.send(s.mix, now);
    },
  };
}

function echo(env: FxEnv, pingPong: boolean, extra?: (ctx: BaseAudioContext) => AudioNode[]) {
  const { ctx } = env;
  const left = ctx.createDelay(8);
  const right = ctx.createDelay(8);
  const feedback = gainNode(ctx, 0.3);
  const tone = filterNode(ctx, "lowpass", 6000);
  const cut = filterNode(ctx, "highpass", 120);
  const merge = ctx.createChannelMerger(2);
  const output = gainNode(ctx);
  const loop = chain(tone, cut, ...(extra?.(ctx) ?? []));
  loop.output.connect(left);
  if (pingPong) {
    left.connect(right);
    right.connect(feedback).connect(loop.input);
  } else {
    left.connect(feedback).connect(loop.input);
    loop.output.connect(right);
  }
  left.connect(merge, 0, 0);
  right.connect(merge, 0, 1);
  merge.connect(output);
  const input = gainNode(ctx);
  input.channelCount = pingPong ? 1 : 2;
  if (pingPong) input.channelCountMode = "explicit";
  const late = loopLag() / ctx.sampleRate;
  const wait = ctx.createDelay(0.1);
  wait.delayTime.value = pingPong ? 0 : late;
  input.connect(wait).connect(loop.input);
  const mix = dryWet(ctx, input, output);
  const time = (l: number, r: number, now: number | null) => {
    setParam(left.delayTime, pingPong ? l : l - late, now);
    setParam(right.delayTime, r - late, now);
  };
  return { left, right, feedback, tone, mix, time };
}

function wobble(env: FxEnv, voices: { base: number; phase: number }[], loops = false) {
  const { ctx } = env;
  const input = gainNode(ctx);
  const output = gainNode(ctx);
  const merge = ctx.createChannelMerger(2);
  merge.connect(output);
  const parts = voices.map((voice, i) => {
    const delay = ctx.createDelay(0.1);
    delay.delayTime.value = voice.base;
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, Math.sin(voice.phase)]), new Float32Array([0, Math.cos(voice.phase)])));
    const depth = gainNode(ctx, 0);
    osc.connect(depth).connect(delay.delayTime);
    osc.start();
    const entry = gainNode(ctx);
    const back = loops ? gainNode(ctx, 0) : null;
    input.connect(entry).connect(delay).connect(merge, 0, i % 2);
    if (back) {
      const rest = ctx.createDelay(0.1);
      rest.delayTime.value = (quantum - loopLag()) / ctx.sampleRate;
      delay.connect(back);
      (loopLag() < quantum ? back.connect(rest) : back).connect(entry);
    }
    return { delay, osc, depth, back, base: voice.base };
  });
  return { input, output, parts, stop: () => parts.forEach((p) => p.osc.stop()) };
}

const freeSpeed = (value: number): FxParam => ({ key: "rate", label: "Free Speed", min: 0.05, max: 24, value, unit: "Hz", log: true });
const cycleBeats = ({ bpm }: FxEnv, p: FxValues) => (v(p, "time") > divisions.length - 0.5 ? bpm() / 60 / (p.rate ?? 1) : divisionLength(v(p, "time")));

function pulse<T extends AudioNode>(env: FxEnv, node: T, target: (node: T) => AudioParam, curve: (phase: number) => number): FxNode {
  const shape = syncedShape(env, [{ param: target(node) }], curve);
  return {
    input: node,
    output: node,
    update: (p, now) => {
      shape.setBeats(cycleBeats(env, p));
      setParam(shape.depth, v(p, "depth") / 100, now);
    },
    sync: shape.sync,
    stop: shape.stop,
  };
}

const sidechain = (x: number) => -Math.pow(1 - Math.min(1, x * 1.15), 2.2);
const gatePatterns: number[][] = [
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1],
  [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0],
];

export const spaceFx: FxDef[] = [
  {
    type: "slap",
    name: "Quick Echo",
    blurb: "One short repeat for depth.",
    category: "One Knob",
    params: [pct("amount", "Amount", 35)],
    build: (env) => {
      const e = echo(env, false);
      return {
        input: e.mix.input,
        output: e.mix.output,
        update: (p, now) => {
          e.time(0.11, 0.125, now);
          setParam(e.feedback.gain, 0.12, now);
          setParam(e.tone.frequency, 5000, now);
          e.mix.send((v(p, "amount") / 100) * 0.8, now);
        },
      };
    },
  },
  {
    type: "roomy",
    name: "Room",
    blurb: "Puts it in a real room.",
    category: "One Knob",
    params: [pct("amount", "Amount", 35)],
    build: (env) => reverb(env, (p) => ({ seconds: 0.7, tone: 0.7, pre: 0.004, mix: (v(p, "amount") / 100) * 0.8 })),
  },
  {
    type: "delay",
    name: "Delay",
    blurb: "Repeats in time with the song.",
    category: "Delay",
    params: [choice("time", "Time", [...divisions, "Free"], 4), { key: "free", label: "Free Time", min: 20, max: 2000, value: 350, unit: "ms", log: true }, pct("feedback", "Feedback", 35), hz("tone", "Tone", 400, 16000, 6000), pct("mix", "Mix", 30)],
    build: (env) => {
      const e = echo(env, false);
      return {
        input: e.mix.input,
        output: e.mix.output,
        update: (p, now) => {
          const time = v(p, "time") > divisions.length - 0.5 ? v(p, "free") / 1000 : divisionSeconds(v(p, "time"), env.bpm());
          e.time(time, time, now);
          setParam(e.feedback.gain, (v(p, "feedback") / 100) * 0.95, now);
          setParam(e.tone.frequency, v(p, "tone"), now);
          e.mix.send(v(p, "mix") / 100, now);
        },
      };
    },
  },
  {
    type: "pingpong",
    name: "Ping Pong",
    blurb: "Repeats bounce between left and right.",
    category: "Delay",
    params: [choice("left", "Left", divisions, 2), choice("right", "Right", divisions, 2), pct("feedback", "Feedback", 40), hz("tone", "Tone", 400, 16000, 7000), pct("mix", "Mix", 35)],
    build: (env) => {
      const e = echo(env, true);
      return {
        input: e.mix.input,
        output: e.mix.output,
        update: (p, now) => {
          e.time(divisionSeconds(v(p, "left"), env.bpm()), divisionSeconds(v(p, "right"), env.bpm()), now);
          setParam(e.feedback.gain, (v(p, "feedback") / 100) * 0.95, now);
          setParam(e.tone.frequency, v(p, "tone"), now);
          e.mix.send(v(p, "mix") / 100, now);
        },
      };
    },
  },
  {
    type: "tapeecho",
    name: "Tape Echo",
    blurb: "Worn repeats that get darker.",
    category: "Delay",
    params: [choice("time", "Time", divisions, 3), pct("feedback", "Feedback", 45), pct("wear", "Wear", 40), pct("mix", "Mix", 30)],
    build: (env) => {
      const shaper = env.ctx.createWaveShaper();
      const e = echo(env, false, () => [shaper]);
      const drift = [lfo(env.ctx, "sine", e.left.delayTime), lfo(env.ctx, "triangle", e.right.delayTime)];
      return {
        input: e.mix.input,
        output: e.mix.output,
        update: (p, now) => {
          const wear = v(p, "wear") / 100;
          const time = divisionSeconds(v(p, "time"), env.bpm());
          e.time(time, time * 1.006, now);
          setParam(e.feedback.gain, (v(p, "feedback") / 100) * 0.9, now);
          setParam(e.tone.frequency, 7000 - wear * 5200, now);
          shaper.curve = shaperCurve("soft", wear * 0.08);
          drift.forEach((d, i) => {
            setParam(d.rate, 0.6 + i * 0.35, now);
            setParam(d.depth, wear * 0.0016, now);
          });
          e.mix.send(v(p, "mix") / 100, now);
        },
        stop: () => drift.forEach((d) => d.stop()),
      };
    },
  },
  {
    type: "reverb",
    name: "Reverb",
    blurb: "From a small room to a huge hall.",
    category: "Reverb",
    params: [pct("size", "Size", 40), pct("tone", "Tone", 60), { key: "pre", label: "Pre Delay", min: 0, max: 200, value: 15, unit: "ms" }, pct("mix", "Mix", 30)],
    build: (env) => reverb(env, (p) => ({ seconds: 0.4 + Math.pow(v(p, "size") / 100, 1.7) * 7, tone: v(p, "tone") / 100, pre: v(p, "pre") / 1000, mix: v(p, "mix") / 100 })),
  },
  {
    type: "plate",
    name: "Vocal Plate",
    blurb: "Smooth and dense, sits well behind a voice.",
    category: "Reverb",
    params: [{ key: "decay", label: "Decay", min: 0.4, max: 5, value: 1.7, unit: "s" }, pct("tone", "Tone", 75), { key: "pre", label: "Pre Delay", min: 0, max: 200, value: 35, unit: "ms" }, pct("mix", "Mix", 25)],
    build: (env) => reverb(env, (p) => ({ seconds: v(p, "decay"), tone: v(p, "tone") / 100, pre: v(p, "pre") / 1000, mix: v(p, "mix") / 100, early: false })),
  },
  {
    type: "shimmer",
    name: "Shimmer",
    blurb: "A long reverb with an octave glowing on top.",
    category: "Reverb",
    params: [pct("size", "Size", 70), pct("shimmer", "Shimmer", 45), pct("mix", "Mix", 30)],
    build: ({ ctx }) => {
      const input = gainNode(ctx);
      const space = convolver(ctx);
      const up = worklet(ctx, "runo-shift");
      const glow = gainNode(ctx);
      const wetOut = filterNode(ctx, "highpass", 200);
      input.connect(space);
      input.connect(up).connect(glow).connect(space);
      space.connect(wetOut);
      const mix = dryWet(ctx, input, wetOut);
      workletParam(up, "semitonesA", 12, null);
      return {
        input: mix.input,
        output: mix.output,
        update: (p, now) => {
          const buffer = impulse(ctx, 2 + (v(p, "size") / 100) * 6, 0.75, 1, false);
          if (space.buffer !== buffer) space.buffer = buffer;
          setParam(glow.gain, (v(p, "shimmer") / 100) * 1.4, now);
          mix.send(v(p, "mix") / 100, now);
        },
      };
    },
  },
  {
    type: "chorus",
    name: "Chorus",
    blurb: "Wide, moving and thick.",
    category: "Modulation",
    params: [pct("depth", "Depth", 45), { key: "speed", label: "Speed", min: 0.05, max: 6, value: 0.8, unit: "Hz", log: true }, pct("mix", "Mix", 50)],
    build: (env) => {
      const w = wobble(env, [{ base: 0.014, phase: 0 }, { base: 0.017, phase: Math.PI / 2 }, { base: 0.022, phase: Math.PI }, { base: 0.026, phase: Math.PI * 1.5 }]);
      const mix = dryWet(env.ctx, w.input, w.output);
      return {
        input: mix.input,
        output: mix.output,
        update: (p, now) => {
          w.parts.forEach((part, i) => {
            setParam(part.osc.frequency, v(p, "speed") * (1 + i * 0.07), now);
            setParam(part.depth.gain, (v(p, "depth") / 100) * 0.0045, now);
          });
          mix.mix((v(p, "mix") / 100) * 0.8, now);
        },
        stop: w.stop,
      };
    },
  },
  {
    type: "flanger",
    name: "Flanger",
    blurb: "A jet plane sweep.",
    category: "Modulation",
    params: [pct("depth", "Depth", 60), { key: "speed", label: "Speed", min: 0.03, max: 5, value: 0.25, unit: "Hz", log: true }, pct("feedback", "Feedback", 50), pct("mix", "Mix", 50)],
    build: (env) => {
      const w = wobble(env, [{ base: 0.004, phase: 0 }, { base: 0.004, phase: 0.6 }], true);
      const mix = dryWet(env.ctx, w.input, w.output);
      return {
        input: mix.input,
        output: mix.output,
        update: (p, now) => {
          for (const part of w.parts) {
            setParam(part.osc.frequency, v(p, "speed"), now);
            setParam(part.depth.gain, (v(p, "depth") / 100) * 0.0034, now);
            if (part.back) setParam(part.back.gain, (v(p, "feedback") / 100) * 0.88, now);
          }
          mix.mix(v(p, "mix") / 100, now);
        },
        stop: w.stop,
      };
    },
  },
  {
    type: "phaser",
    name: "Phaser",
    blurb: "Slow swirling notches.",
    category: "Modulation",
    params: [pct("depth", "Depth", 70), { key: "speed", label: "Speed", min: 0.03, max: 8, value: 0.4, unit: "Hz", log: true }, pct("feedback", "Feedback", 40), pct("mix", "Mix", 50)],
    build: ({ ctx }) => {
      const stages = [350, 620, 1100, 1900, 2800, 4200].map((f) => filterNode(ctx, "allpass", f, 0.6));
      const line = chain(gainNode(ctx), ...stages);
      const back = gainNode(ctx, 0);
      const loop = ctx.createDelay(0.01);
      line.output.connect(back).connect(loop).connect(line.input);
      const sweeps = stages.map((s) => lfo(ctx, "sine", s.detune));
      const mix = dryWet(ctx, line.input, line.output);
      return {
        input: mix.input,
        output: mix.output,
        update: (p, now) => {
          for (const s of sweeps) {
            setParam(s.rate, v(p, "speed"), now);
            setParam(s.depth, v(p, "depth") * 18, now);
          }
          setParam(back.gain, (v(p, "feedback") / 100) * 0.7, now);
          mix.mix(v(p, "mix") / 100, now);
        },
        stop: () => sweeps.forEach((s) => s.stop()),
      };
    },
  },
  {
    type: "vibrato",
    name: "Vibrato",
    blurb: "Pitch that wavers up and down.",
    category: "Modulation",
    params: [pct("depth", "Depth", 35), { key: "speed", label: "Speed", min: 0.5, max: 10, value: 5, unit: "Hz", log: true }],
    lag: () => 0.008,
    build: (env) => {
      const w = wobble(env, [{ base: 0.008, phase: 0 }, { base: 0.008, phase: 0 }]);
      return {
        input: w.input,
        output: w.output,
        update: (p, now) => {
          for (const part of w.parts) {
            setParam(part.osc.frequency, v(p, "speed"), now);
            setParam(part.depth.gain, ((v(p, "depth") / 100) * 0.012) / Math.max(1, v(p, "speed")), now);
          }
        },
        stop: w.stop,
      };
    },
  },
  {
    type: "doubler",
    name: "Doubler",
    blurb: "Sounds like the part was sung twice.",
    category: "Modulation",
    params: [pct("spread", "Spread", 70), pct("amount", "Amount", 50)],
    build: (env) => {
      const w = wobble(env, [{ base: 0.021, phase: 0 }, { base: 0.029, phase: 2.1 }]);
      const mix = dryWet(env.ctx, w.input, w.output);
      return {
        input: mix.input,
        output: mix.output,
        update: (p, now) => {
          w.parts.forEach((part, i) => {
            setParam(part.osc.frequency, 0.37 + i * 0.21, now);
            setParam(part.depth.gain, (v(p, "spread") / 100) * 0.003, now);
          });
          mix.send((v(p, "amount") / 100) * 0.9, now);
        },
        stop: w.stop,
      };
    },
  },
  {
    type: "tremolo",
    name: "Tremolo",
    blurb: "Volume that pulses in time.",
    category: "Rhythmic",
    params: [choice("time", "Time", [...divisions, "Free"], 2), pct("depth", "Depth", 60), freeSpeed(4)],
    build: (env) => pulse(env, gainNode(env.ctx), (n) => n.gain, (x) => Math.cos(x * 2 * Math.PI) / 2 - 0.5),
  },
  {
    type: "autofilter",
    name: "Auto Filter",
    blurb: "A filter that opens and closes in time.",
    category: "Rhythmic",
    params: [choice("time", "Time", [...divisions, "Free"], 7), hz("cutoff", "Cutoff", 100, 8000, 900), pct("depth", "Depth", 60), { key: "resonance", label: "Resonance", min: 0.5, max: 14, value: 3, log: true }, choice("mode", "Mode", ["Low Pass", "High Pass", "Band Pass"], 0), freeSpeed(0.5)],
    build: (env) => {
      const node = filterNode(env.ctx, "lowpass", 900, 3);
      const shape = syncedShape(env, [{ param: node.detune }], (x) => Math.sin(x * 2 * Math.PI));
      return {
        input: node,
        output: node,
        update: (p, now) => {
          node.type = (["lowpass", "highpass", "bandpass"] as const)[Math.round(v(p, "mode"))] ?? "lowpass";
          shape.setBeats(cycleBeats(env, p));
          setParam(node.frequency, v(p, "cutoff"), now);
          setParam(node.Q, v(p, "resonance"), now);
          setParam(shape.depth, v(p, "depth") * 30, now);
        },
        sync: shape.sync,
        stop: shape.stop,
      };
    },
  },
  {
    type: "pumper",
    name: "Pumper",
    blurb: "Ducks on every beat like a sidechained kick.",
    category: "Rhythmic",
    params: [choice("time", "Time", divisions, 4), pct("depth", "Depth", 70)],
    build: (env) => pulse(env, gainNode(env.ctx), (n) => n.gain, sidechain),
  },
  {
    type: "chopper",
    name: "Chopper",
    blurb: "Cuts the sound into a rhythm.",
    category: "Rhythmic",
    params: [choice("pattern", "Pattern", ["Straight", "Offbeat", "Gallop", "Holes"], 0), pct("depth", "Depth", 100)],
    build: (env) => {
      const node = gainNode(env.ctx);
      const shapes = gatePatterns.map((steps) =>
        syncedShape(env, [{ param: node.gain }], (x) => {
          const at = x * steps.length;
          const inside = at % 1;
          const open = steps[Math.floor(at)] ?? 0;
          return open ? -Math.max(0, 1 - inside * 14) * (steps[(Math.floor(at) + steps.length - 1) % steps.length] ? 0 : 1) : -Math.min(1, inside * 14);
        }),
      );
      return {
        input: node,
        output: node,
        update: (p, now) =>
          shapes.forEach((s, i) => {
            s.setBeats(4);
            setParam(s.depth, i === Math.round(v(p, "pattern")) ? v(p, "depth") / 100 : 0, now);
          }),
        sync: (time, beat) => shapes.forEach((s) => s.sync(time, beat)),
        stop: () => shapes.forEach((s) => s.stop()),
      };
    },
  },
  {
    type: "pitch",
    name: "Pitch Shifter",
    blurb: "Moves everything up or down.",
    category: "Pitch",
    params: [{ key: "semitones", label: "Semitones", min: -24, max: 24, value: 12, unit: "st" }, pct("mix", "Mix", 100)],
    lag: (p) => (v(p, "mix") > 99 ? 0.025 : 0),
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-shift");
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "semitonesA", Math.round(v(p, "semitones")), now);
          workletParam(node, "gainA", v(p, "mix") / 100, now);
          workletParam(node, "dry", 1 - v(p, "mix") / 100, now);
        },
      };
    },
  },
  {
    type: "octaver",
    name: "Octaver",
    blurb: "Adds an octave below and above.",
    category: "Pitch",
    params: [pct("down", "Below", 50), pct("up", "Above", 0), pct("dry", "Original", 100)],
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-shift");
      workletParam(node, "semitonesA", -12, null);
      workletParam(node, "semitonesB", 12, null);
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "gainA", v(p, "down") / 100, now);
          workletParam(node, "gainB", v(p, "up") / 100, now);
          workletParam(node, "dry", v(p, "dry") / 100, now);
        },
      };
    },
  },
];
