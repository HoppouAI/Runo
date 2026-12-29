import { decibels, worklet, workletParam, type FxDef, type FxParam } from "./fx-core";

const share = (key: string, label: string): FxParam => ({ key, label, min: 0, max: 200, value: 100, unit: "%" });
const lag = (Math.ceil((0.161 * 48000) / 16) * 16) / 48000;

export const voiceFx: FxDef[] = [
  {
    type: "voice",
    name: "Voice Shaper",
    blurb: "Formant, drift, vibrato and gain for one voice at a time.",
    words: "format throat gender deeper higher size wobble",
    category: "Pitch",
    params: [share("drift", "Drift"), share("vibrato", "Vibrato"), { key: "formant", label: "Formant", min: -12, max: 12, value: 0, unit: "st" }, decibels("gain", "Gain", -24, 12, 0)],
    lag: () => lag,
    build: ({ ctx }) => {
      const node = worklet(ctx, "runo-voice");
      return {
        input: node,
        output: node,
        update: (p, now) => {
          workletParam(node, "drift", (p.drift ?? 100) / 100, now);
          workletParam(node, "vibrato", (p.vibrato ?? 100) / 100, now);
          workletParam(node, "formant", p.formant ?? 0, now);
          workletParam(node, "gain", p.gain ?? 0, now);
        },
      };
    },
  },
];
