import type { StudioMatchScore } from "@runo/shared";
import { effectsOf, eqBands, fitEq, fromUnit, names, plain, stages, toUnit, uses, without, type Settings, type Stage } from "./chain";
import { evolution, seeded } from "./evolve";
import type { Tried } from "./hands";
import { follow, gaps, toneGap, type Gaps, type Sound } from "./measure";

export type Vectors = { name: string; parts: string[]; clip: number[][] }[];
export type Goal = { want: Sound; loud: number; together: boolean; bpm: number; vectors: Vectors | null; rounds?: number; size?: number };
export type Tools = { attempt: (effects: { type: string; params: Record<string, number> }[]) => Promise<Tried>; say: (doing: string, progress: number) => void };
export type Try = { settings: Settings; sound: Sound; gaps: Gaps; along: number; apart: number; score: number };

const maxTone = 14;
const partWeights: Record<string, number> = { mid: 0.6, side: 0.4, stereo: 1 };

export function apart(a: Vectors, b: Vectors) {
  const each = a.map((model) => {
    const other = b.find((m) => m.name === model.name);
    if (!other) return 0;
    return model.parts.reduce((sum, part, p) => {
      const [x, y] = [model.clip[p] ?? [], other.clip[p] ?? []];
      return sum + (partWeights[part] ?? 1) * (1 - x.reduce((dot, v, i) => dot + v * (y[i] as number), 0));
    }, 0);
  });
  return each.length ? each.reduce((s, x) => s + x, 0) / each.length : 0;
}

const strain = (s: Settings) => {
  const eq = eqBands.reduce((sum, f) => sum + Math.abs(s[`b${f}`] as number), 0) / eqBands.length;
  return eq * 0.02 + (s.warmth as number) * 0.002 + (s.deess as number) * 0.001 + (s.double as number) * 0.0015 + (s.echo as number) * 0.003 + (s.plate as number) * 0.002 + Math.log2(s.ratio as number) * 0.03;
};

export async function search({ want, loud, together, bpm, vectors, rounds = 16, size = 24 }: Goal, { attempt, say }: Tools) {
  const judge = (settings: Settings, { sound, vectors: heard }: Tried): Try => {
    const g = gaps(want, sound);
    const along = together ? follow(want, sound) : 0;
    const far = vectors && heard ? apart(vectors, heard) : 0;
    const score = g.tone + 0.35 * g.width + 1.1 * g.levels + 0.9 * g.falls + 0.35 * g.punch + 1.5 * along + 7 * far + strain(settings);
    return { settings, sound, gaps: g, along, apart: far, score };
  };
  const test = (list: Settings[]) => Promise.all(list.map(async (s) => judge(s, await attempt(effectsOf(s, { loud, bpm })))));
  const one = async (s: Settings) => (await test([s]))[0] as Try;

  const nudge = (t: Try, by = 0.8): Settings => {
    const fix = fitEq(toneGap(want, t.sound).map((x) => Math.max(-maxTone, Math.min(maxTone, x))));
    return { ...t.settings, ...Object.fromEntries(eqBands.map((f, i) => [`b${f}`, Math.max(-14, Math.min(f > 8000 ? 12 : 14, (t.settings[`b${f}`] as number) + by * (fix[i] as number)))])) };
  };
  const better = (a: Try, b: Try) => (b.score < a.score ? b : a);
  const none = (Object.keys(stages) as Stage[]).reduce((s, stage) => without(s, stage), plain());

  say("Listening", 0.05);
  const start = await one(none);
  let best = start;
  best = (await test([1, 0.7, 0.4].map((by) => nudge(start, by)))).reduce(better, best);

  const sweeps: ((s: Settings) => Settings[])[] = [
    (s) => [30, 70, 100, 140, 190, 260].map((cut) => ({ ...s, cut })),
    (s) => [2, 4, 8].flatMap((ratio) => [-16, -8, 0].flatMap((threshold) => ([[2, 70], [15, 250]] as const).map(([attack, release]) => ({ ...s, ratio, threshold, attack, release })))),
    (s) => [12, 28, 50].flatMap((plate) => [0.7, 1.6, 3.2].map((decay) => ({ ...s, plate, decay }))),
    (s) => [90, 125, 167, 214, 250, 300, 375, 430, 500, 600, 750].map((echoTime) => ({ ...s, echo: 25, echoTime })),
    (s) => [...[25, 60].map((double) => ({ ...s, double })), ...[25, 55].map((warmth) => ({ ...s, warmth })), ...[40, 80].map((deess) => ({ ...s, deess })), ...[4, 8].map((push) => ({ ...s, push }))],
  ];
  let step = 0;
  for (const pass of [0, 1]) {
    for (const sweep of sweeps) {
      say("Trying effects", 0.08 + (0.32 * step++) / (sweeps.length * 2));
      const lead = (await test(sweep(best.settings))).reduce(better);
      if (lead.score < best.score) best = lead;
      else if (pass === 0) continue;
      best = (await test([0.5, 0.9].map((by) => nudge(best, by)))).reduce(better, best);
    }
  }

  const evolving = evolution(names.map((n) => toUnit(n, best.settings[n] as number)), { step: 0.12, size, random: seeded(7) });
  for (let round = 0; round < rounds; round++) {
    say("Getting closer", 0.4 + (0.5 * round) / rounds);
    const xs = evolving.ask();
    const tries = await test(xs.map((x) => Object.fromEntries(names.map((n, i) => [n, fromUnit(n, x[i] as number)]))));
    const over = xs.map((x) => x.reduce((sum, v) => sum + Math.max(0, -v, v - 1) ** 2, 0) * 4);
    evolving.tell(tries.map((t, i) => ({ x: xs[i] as number[], score: t.score + (over[i] as number) })));
    best = tries.reduce(better, best);
    if (round % 4 === 3) {
      const old = best;
      best = (await test([0.35, 0.7].map((by) => nudge(old, by)))).reduce(better, old);
      if (best !== old) evolving.move((x, i) => x + toUnit(names[i] as string, best.settings[names[i] as string] as number) - toUnit(names[i] as string, old.settings[names[i] as string] as number));
    }
  }

  say("Cleaning up", 0.92);
  for (const stage of (Object.keys(stages) as Stage[]).filter((s) => s !== "eq")) {
    if (!uses(best.settings, stage)) continue;
    const bare = await one(without(best.settings, stage));
    if (bare.score < best.score * 1.01 + 0.02) best = bare;
  }
  return { start, best };
}

export const scoreFor = (t: Try): StudioMatchScore => {
  const r = (x: number) => Math.round(x * 100) / 100;
  return { tone: r(t.gaps.tone), width: r(t.gaps.width), dynamics: r((t.gaps.levels + t.gaps.punch) / 2), space: r(t.gaps.falls) };
};
