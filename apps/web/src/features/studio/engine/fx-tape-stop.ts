import { choice, pct, setParam, worklet, workletParam, type FxDef, type FxValues } from "./fx-core";

const lengths: [name: string, beats: number][] = [["1/8", 0.5], ["1/4", 1], ["1/2", 2], ["3/4", 3], ["1 bar", 4], ["2 bars", 8]];
const longest = 8;
const free = lengths.length;
const stopBeats = lengths.map(([, beats]) => beats);

export const tapeStopSeconds = (v: FxValues, bpm: number) => Math.min(longest, (v.stop ?? 0) > free - 0.5 ? (v.stopFree ?? 0) / 1000 : ((stopBeats[Math.round(v.stop ?? 0)] ?? 1) * 60) / bpm);
const startSeconds = (v: FxValues, bpm: number) => {
  const at = Math.round(v.start ?? 0);
  return at === 0 ? 0 : Math.min(longest, at > free ? (v.startFree ?? 0) / 1000 : ((stopBeats[at - 1] ?? 1) * 60) / bpm);
};

export const tapeStop: FxDef = {
  type: "tapestop",
  name: "Tape Stop",
  blurb: "Slows the sound to a stop, like a tape that gets switched off",
  words: "tapestop vinyl stop record stop turntable brake slow down pitch drop halt spin",
  category: "Rhythmic",
  cue: { key: "stopped", on: "Stop the tape", off: "Start the tape", seconds: tapeStopSeconds },
  params: [
    { ...choice("stopped", "Tape", ["Tape is playing", "Tape is stopped"], 0), toggle: true },
    choice("stop", "Stop Time", [...lengths.map(([name]) => `Stops in ${name}`), "Stops in free time"], 2),
    choice("start", "Start Time", ["Starts at once", ...lengths.map(([name]) => `Starts in ${name}`), "Starts in free time"], 0),
    pct("curve", "Curve", 50),
    { key: "stopFree", label: "Free Stop", min: 50, max: longest * 1000, value: 800, unit: "ms", log: true },
    { key: "startFree", label: "Free Start", min: 50, max: longest * 1000, value: 300, unit: "ms", log: true },
  ],
  build: ({ ctx, bpm }) => {
    const node = worklet(ctx, "runo-tape-stop");
    const stopped = node.parameters.get("stopped") as AudioParam;
    return {
      input: node,
      output: node,
      cue: stopped,
      update: (v, now) => {
        if (v.stopped !== undefined) setParam(stopped, v.stopped, now);
        workletParam(node, "fall", tapeStopSeconds(v, bpm()), now);
        workletParam(node, "rise", startSeconds(v, bpm()), now);
        workletParam(node, "bend", Math.pow(4, ((v.curve ?? 50) - 50) / 50), now);
      },
    };
  },
};
