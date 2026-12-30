import type { Follow, FollowAsk } from "./follow-notes";
import { choice, divisionLength, divisions, filterNode, gainNode, hz, pct, setParam, type FxDef, type FxValues } from "./fx-core";
import type { Hit } from "./sources";

const pieces = 10;
const kicks: [string, string[], string][] = [
  ["Everything", [], "all"],
  ["Kick", ["kick"], "low"],
  ["Snare and clap", ["snare", "clap"], "mid"],
  ["Hats", ["hat", "open"], "high"],
];
const v = (p: FxValues, key: string) => p[key] ?? 0;

type Duck = { start: number; down: number; up: number; end: number; floor: number; bend: number };

const isWanted = (hit: Hit, [, drums, band]: (typeof kicks)[number]) => (hit.drum ? drums.length === 0 || drums.includes(hit.drum) : (hit.band ?? band) === band);

function ducksIn({ from, to, spb, hits, heard, values }: FollowAsk): Duck[] {
  const look = values(from);
  const beats = (ms: number) => ms / 1000 / spb;
  const every = divisionLength(v(look, "rate"));
  const longest = beats(v(look, "hold") + v(look, "release") + v(look, "attack")) + 8;
  const first = Math.max(0, Math.ceil((from - longest) / every));
  const pulse = Array.from({ length: Math.max(0, Math.ceil((to + 1) / every) - first) }, (_, i): Hit => ({ beat: (first + i) * every, length: every / 2, level: 1, pitch: 0 }));
  const wanted = kicks[Math.round(v(look, "listen"))] ?? (kicks[0] as (typeof kicks)[number]);
  const least = 1 - v(look, "sense") / 100;
  const used = heard ? hits.filter((h) => isWanted(h, wanted) && h.level >= least * 0.9) : pulse;
  return used.flatMap((hit) => {
    if (hit.beat > to + 1 || hit.beat + hit.length + longest < from) return [];
    const p = values(hit.beat);
    const depth = (v(p, "amount") / 100) * (1 - (v(p, "touch") / 100) * (1 - Math.min(1, hit.level)));
    const start = hit.beat - beats(v(p, "early"));
    const down = start + Math.max(1e-4, beats(v(p, "attack")));
    const up = Math.max(down, v(p, "stay") >= 0.5 ? hit.beat + hit.length : down) + beats(v(p, "hold"));
    return [{ start, down, up, end: up + Math.max(1e-4, beats(v(p, "release"))), floor: 1 - depth, bend: Math.pow(2, (v(p, "curve") - 50) / 25) }];
  });
}

function levelAt(beat: number, { start, down, up, end, floor, bend }: Duck) {
  if (beat <= start || beat >= end) return 1;
  if (beat < down) return 1 + ((floor - 1) * (beat - start)) / (down - start);
  if (beat <= up) return floor;
  return floor + (1 - floor) * Math.pow((beat - up) / (end - up), bend);
}

const known = new WeakMap<FollowAsk, Duck[]>();
function ducksOf(ask: FollowAsk) {
  const hit = known.get(ask) ?? ducksIn(ask);
  known.set(ask, hit);
  return hit;
}

const duck: Follow = {
  rest: 1,
  stops: (ask) => ducksOf(ask).flatMap((d) => [d.start, d.down, d.up, ...Array.from({ length: pieces }, (_, i) => d.up + ((d.end - d.up) * (i + 1)) / pieces)]).filter((beat) => beat > ask.from && beat < ask.to),
  at: (beat, ask) => {
    let level = 1;
    for (const d of ducksOf(ask)) level = Math.min(level, levelAt(beat, d));
    return [level];
  },
};

export const sidechain: FxDef = {
  type: "sidechain",
  name: "Sidechain",
  blurb: "Turns this track down each time another track hits, like a kick pumping a pad.",
  words: "side chain ducking duck pump pumping kick ducker compressor",
  category: "Rhythmic",
  wide: true,
  source: { label: "Listens To", none: "No track, just the beat" },
  params: [
    choice("listen", "Reacts To", kicks.map(([name]) => name), 1),
    choice("rate", "Without a Track", divisions.map((name) => `Every ${name}`), 4),
    choice("stay", "Length", ["Once per hit", "While it plays"], 0),
    choice("band", "Ducks", ["Whole sound", "Only the lows", "Only the highs"], 0),
    pct("amount", "Amount", 80),
    pct("sense", "Sensitivity", 75),
    { key: "attack", label: "Attack", min: 0, max: 100, value: 3, unit: "ms" },
    { key: "hold", label: "Hold", min: 0, max: 500, value: 20, unit: "ms" },
    { key: "release", label: "Release", min: 10, max: 2000, value: 260, unit: "ms", log: true },
    pct("curve", "Curve", 50),
    { key: "early", label: "Early", min: 0, max: 100, value: 0, unit: "ms" },
    pct("touch", "Follow Hits", 0),
    hz("split", "Split At", 40, 8000, 200),
  ],
  follow: duck,
  build: ({ ctx }) => {
    const [input, output, ducked] = [gainNode(ctx), gainNode(ctx), gainNode(ctx)];
    const whole = gainNode(ctx, 0);
    const sides = (["lowpass", "highpass"] as const).map((type) => {
      const [a, b] = [filterNode(ctx, type, 200), filterNode(ctx, type, 200)];
      const [toDuck, past] = [gainNode(ctx, 0), gainNode(ctx, 0)];
      input.connect(a).connect(b).connect(toDuck).connect(ducked);
      b.connect(past).connect(output);
      return { filters: [a, b], toDuck, past };
    });
    input.connect(whole).connect(ducked).connect(output);
    return {
      input,
      output,
      follows: [ducked.gain],
      update: (p, now) => {
        const band = Math.round(v(p, "band"));
        setParam(whole.gain, band === 0 ? 1 : 0, now);
        sides.forEach(({ filters, toDuck, past }, i) => {
          for (const filter of filters) setParam(filter.frequency, v(p, "split"), now);
          setParam(toDuck.gain, band === i + 1 ? 1 : 0, now);
          setParam(past.gain, band !== 0 && band !== i + 1 ? 1 : 0, now);
        });
      },
    };
  },
};
